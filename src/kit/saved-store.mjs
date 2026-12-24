// Where the saved collection lives. Saving always works in the browser it happens
// in (localStorage for the records, Cache Storage for the pictures). With a GitHub
// token set, the same collection is also kept in a private repo, which makes it
// permanent and shared between the owner's devices.
//
// Everything outside is passed in (storage, caches, fetch, clock), so
// tests/saved-store.test.mjs runs the whole thing against a fake GitHub.
import { live, merge, parse, picture, serialize, snapshot, splitKey, tombstone } from './saved.mjs';

export const SYNC_REPO = 'toamig/radar-saved';
const API = `https://api.github.com/repos/${SYNC_REPO}`;
const FILE = 'saved.json';
const ITEMS_KEY = 'radar-saved';
const TOKEN_KEY = 'radar-saved-token';
const CACHE = 'radar-saved';

/** An error whose message is written for the owner to read. */
export class SyncError extends Error {}

function toBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
const fromBase64 = (s) => Uint8Array.from(atob(s.replace(/\s/g, '')), (c) => c.charCodeAt(0));

/**
 * @param {object} env
 * @param {Storage} env.storage
 * @param {CacheStorage | undefined} env.caches
 * @param {typeof fetch} env.fetch
 * @param {string} env.base The site's base path, ending in a slash.
 * @param {() => number} [env.now]
 */
export function createStore({ storage, caches, fetch, base, now = Date.now }) {
  const listeners = new Set();
  const load = () => parse(storage.getItem(ITEMS_KEY));
  const write = (items) => {
    storage.setItem(ITEMS_KEY, serialize(items));
    listeners.forEach((fn) => fn());
  };
  const change = (key, rec) => write({ ...load(), [key]: rec });
  const openCache = async () => { try { return await caches?.open(CACHE); } catch { return undefined; } };

  // ------------------------------------------------------------ this browser

  async function keepPicture(rec) {
    const pic = picture(rec);
    const cache = pic && (await openCache());
    if (!cache || (await cache.match(base + pic.src))) return;
    try {
      const res = await fetch(base + pic.src);
      if (res.ok) await cache.put(base + pic.src, res);
    } catch { /* The text is saved either way. */ }
  }

  const issues = new Map();
  /** Save the item behind a key, copying it from its issue. */
  async function save(key) {
    const { date } = splitKey(key);
    if (!issues.has(date)) {
      const res = await fetch(`${base}issues/${date}.json`);
      if (!res.ok) throw new SyncError('That issue is no longer online, so it cannot be saved.');
      issues.set(date, await res.json());
    }
    const rec = snapshot(issues.get(date), key, now());
    if (!rec) throw new SyncError('That item is not in its issue any more. Reload the page and try again.');
    change(key, rec);
    await keepPicture(rec);
    return rec;
  }

  function update(key, patch) {
    const rec = load()[key];
    if (rec && !rec.deleted) change(key, { ...rec, ...patch, updatedAt: now() });
  }

  /** Remove an item and return a function that puts it back. */
  function remove(key) {
    const rec = load()[key];
    if (!rec || rec.deleted) return () => {};
    change(key, tombstone(key, now()));
    // Later than the removal even within the same millisecond, so the undo wins a merge.
    return () => change(key, { ...rec, updatedAt: Math.max(now(), (load()[key]?.updatedAt ?? 0) + 1) });
  }

  // ------------------------------------------------------------ GitHub

  const token = () => storage.getItem(TOKEN_KEY) ?? '';

  async function github(path, { accept = 'application/vnd.github+json', ...init } = {}, auth = token()) {
    let res;
    try {
      res = await fetch(`${API}${path}`, {
        ...init,
        // GitHub lets browsers reuse an answer for a minute, which would hand back a stale version.
        cache: 'no-store',
        headers: { Accept: accept, Authorization: `Bearer ${auth}`, 'X-GitHub-Api-Version': '2022-11-28' },
      });
    } catch {
      throw new SyncError('Could not reach GitHub. Your saves are kept here and will sync next time.');
    }
    if (res.status === 401) throw new SyncError('GitHub did not accept the token. It may have expired; make a new one and connect again.');
    if (res.status === 403 || res.status === 429) throw new SyncError('GitHub refused the request. Check that the token has "Contents: Read and write".');
    return res;
  }
  const put = (path, bytes, message, sha) =>
    github(`/contents/${path}`, { method: 'PUT', body: JSON.stringify({ message, content: toBase64(bytes), ...(sha && { sha }) }) });

  async function readRemote() {
    const res = await github(`/contents/${FILE}`);
    if (res.status === 404) return { items: {}, sha: undefined };
    if (!res.ok) throw new SyncError(`GitHub answered ${res.status}. Your saves are kept here and will sync next time.`);
    const file = await res.json();
    let content = file.content;
    if (!content && file.size > 0) {
      // Files over 1 MB come without their content; the blob endpoint has it.
      const blob = await github(`/git/blobs/${file.sha}`);
      if (!blob.ok) throw new SyncError(`GitHub answered ${blob.status} for the collection. Nothing was changed.`);
      content = (await blob.json()).content;
    }
    return { items: parse(new TextDecoder().decode(fromBase64(content))), sha: file.sha };
  }

  /** Upload pictures the private repo does not have yet. A picture that fails is tried again next time. */
  async function pushPictures() {
    const cache = await openCache();
    for (const rec of live(load())) {
      const pic = picture(rec);
      if (rec.img || !pic) continue;
      let res = await cache?.match(base + pic.src);
      if (!res) try { res = await fetch(base + pic.src); } catch { continue; }
      if (!res?.ok) continue;
      const done = await put(pic.remote, new Uint8Array(await res.arrayBuffer()), `picture: ${pic.remote.slice(4)}`);
      // 422 means the file is already there: another item or another device used the same picture.
      if (!done.ok && done.status !== 422) continue;
      const items = load();
      if (items[rec.key] && !items[rec.key].deleted) write({ ...items, [rec.key]: { ...items[rec.key], img: true } });
    }
  }

  async function syncOnce() {
    await pushPictures();
    for (let attempt = 0; attempt < 4; attempt++) {
      const remote = await readRemote();
      // Read local after the network call: something may have been saved meanwhile.
      const local = load();
      const merged = merge(local, remote.items, now());
      const text = serialize(merged);
      if (text !== serialize(local)) write(merged);
      if (text === serialize(remote.items)) return;
      const n = live(merged).length;
      const res = await put(FILE, new TextEncoder().encode(text), `saved: ${n} item${n === 1 ? '' : 's'}`, remote.sha);
      if (res.ok) return;
      // Another device wrote in between: read its version and merge again.
      if (res.status !== 409 && res.status !== 422) throw new SyncError(`GitHub answered ${res.status}. Your saves are kept here and will sync next time.`);
    }
    throw new SyncError('Another device keeps saving at the same time. This will sync next time.');
  }

  let running = null, again = false;
  /** Bring this browser and the private repo together. Calls that overlap share one run, plus one more after it. */
  function sync() {
    if (!token()) return Promise.resolve(false);
    if (running) { again = true; return running; }
    running = (async () => {
      try {
        do { again = false; await syncOnce(); } while (again);
        return true;
      } finally { running = null; }
    })();
    return running;
  }

  /** Check a token against the private repo, keep it in this browser, and sync. */
  async function connect(value) {
    const auth = value.trim();
    if (!auth) throw new SyncError('Paste a token first.');
    const res = await github('', {}, auth);
    if (res.status === 404) throw new SyncError(`The token cannot see ${SYNC_REPO}. Give it access to that repository.`);
    if (!res.ok) throw new SyncError(`GitHub answered ${res.status}. Try again in a moment.`);
    if ((await res.json()).private !== true) throw new SyncError(`${SYNC_REPO} is not private, so nothing was sent to it.`);
    storage.setItem(TOKEN_KEY, auth);
    try { await sync(); } catch (e) { storage.removeItem(TOKEN_KEY); throw e; }
  }

  /** A URL for an item's picture: from this browser, then the private repo, then the live site while its issue is up. */
  async function pictureUrl(rec) {
    const pic = picture(rec);
    if (!pic) return null;
    const cache = await openCache();
    let res = await cache?.match(base + pic.src);
    if (!res && rec.img && token()) {
      try {
        const got = await github(`/contents/${pic.remote}`, { accept: 'application/vnd.github.raw+json' });
        if (got.ok) {
          const blob = new Blob([await got.arrayBuffer()], { type: pic.type });
          await cache?.put(base + pic.src, new Response(blob, { headers: { 'Content-Type': pic.type } }));
          return URL.createObjectURL(blob);
        }
      } catch { /* Fall through to the live site. */ }
    }
    if (!res) try { res = await fetch(base + pic.src); } catch { return null; }
    if (!res?.ok) return null;
    return URL.createObjectURL(new Blob([await res.arrayBuffer()], { type: pic.type }));
  }

  return {
    records: () => live(load()),
    get: (key) => { const r = load()[key]; return r && !r.deleted ? r : null; },
    save, update, remove, sync, connect, pictureUrl,
    connected: () => token() !== '',
    disconnect: () => storage.removeItem(TOKEN_KEY),
    onChange: (fn) => { listeners.add(fn); },
  };
}
