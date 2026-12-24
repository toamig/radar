import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createStore, SYNC_REPO } from '../src/kit/saved-store.mjs';

const ISSUE = {
  date: '2026-12-23', number: 71, ticker: [], lab: [], learn: null, tryThis: null,
  blocks: [{ id: 'violin', kind: 'lesson', lane: 'both', title: 'Violin €', gist: 'g', sources: [{ label: 'S', url: 'https://s.example' }], image: { src: 'img/2026-12-23/violin.webp', alt: '', credit: '' } }],
  sparks: [{ id: 'toy', kind: 'game', lane: 'gamedev', title: 'Toy', hook: 'h', signal: 's', borrow: 'b', where: 'Steam', url: 'https://t.example' }],
};
const VIOLIN = '2026-12-23/story/violin', TOY = '2026-12-23/spark/toy';
const TOKEN = 'test-token';

/** GitHub's contents API for one repo, as strict about versions as the real one. */
function fakeGitHub({ isPrivate = true, bigFile = false } = {}) {
  const files = new Map();
  const log = [];
  const sha = (b64) => createHash('sha1').update(b64).digest('hex');
  const answer = (status, body) => new Response(body === undefined ? null : JSON.stringify(body), { status });
  const fetch = async (url, init = {}) => {
    const u = String(url);
    if (!u.startsWith('https://')) {
      if (u.endsWith('.json')) return u.includes(ISSUE.date) ? answer(200, ISSUE) : answer(404);
      return u.endsWith('violin.webp') ? new Response(new Uint8Array([1, 2, 3])) : answer(404);
    }
    if (api.down) throw new TypeError('offline');
    assert.equal(init.cache, 'no-store');
    if (init.headers.Authorization !== `Bearer ${TOKEN}`) return answer(401, {});
    const path = u.replace(`https://api.github.com/repos/${SYNC_REPO}`, '');
    const method = init.method ?? 'GET';
    log.push(`${method} ${path}`);
    if (path === '') return answer(200, { private: isPrivate });
    if (path.startsWith('/git/blobs/')) {
      const hit = [...files.values()].find((c) => sha(c) === path.slice(11));
      return hit ? answer(200, { content: hit }) : answer(404);
    }
    const name = path.replace('/contents/', '');
    if (method === 'PUT') {
      await api.beforePut?.(name);
      const { content, sha: given } = JSON.parse(init.body);
      const have = files.get(name);
      if (have && !given) return answer(422, {});
      if (have ? sha(have) !== given : given) return answer(409, {});
      files.set(name, content);
      return answer(have ? 200 : 201, {});
    }
    const have = files.get(name);
    if (!have) return answer(404, {});
    if (init.headers.Accept.includes('raw')) return new Response(Buffer.from(have, 'base64'));
    return answer(200, { sha: sha(have), size: have.length, content: bigFile ? '' : have.replace(/(.{60})/g, '$1\n') });
  };
  const api = { fetch, files, log, down: false, beforePut: null, saved: () => JSON.parse(Buffer.from(files.get('saved.json'), 'base64').toString('utf8')).items };
  return api;
}

function fakeBrowser(github, clock) {
  const data = new Map();
  const pics = new Map();
  const cache = { match: async (k) => pics.get(k)?.clone(), put: async (k, r) => { pics.set(k, r.clone()); } };
  const storage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k) };
  return { pics, data, store: createStore({ storage, caches: { open: async () => cache }, fetch: github.fetch, base: '/radar/', now: () => ++clock.t }) };
}

test('saving works with no token and copies the item and its picture', async () => {
  const gh = fakeGitHub();
  const { store, pics } = fakeBrowser(gh, { t: 0 });
  await store.save(VIOLIN);
  assert.equal(store.get(VIOLIN).item.title, 'Violin €');
  assert.ok(pics.has('/radar/img/2026-12-23/violin.webp'));
  assert.equal(await store.sync(), false);
  assert.deepEqual(gh.log, []);
  await assert.rejects(store.save('2026-01-01/story/gone'), /no longer online/);
  await assert.rejects(store.save('2026-12-23/story/gone'), /not in its issue/);
});

test('two browsers end up with the same collection', async () => {
  const gh = fakeGitHub(), clock = { t: 0 };
  const a = fakeBrowser(gh, clock), b = fakeBrowser(gh, clock);
  await a.store.save(VIOLIN);
  await b.store.save(TOY);
  await a.store.connect(` ${TOKEN} `);
  await b.store.connect(TOKEN);
  await a.store.sync();
  for (const s of [a.store, b.store]) assert.deepEqual(s.records().map((r) => r.key).sort(), [TOY, VIOLIN].sort());
  assert.ok(gh.files.has('img/2026-12-23-violin.webp'));
  assert.equal(b.store.get(VIOLIN).item.title, 'Violin €');
  assert.equal(b.store.get(VIOLIN).img, true);

  // The second browser never opened that issue: its picture comes from the private repo.
  assert.ok(await b.store.pictureUrl(b.store.get(VIOLIN)));
  assert.ok(b.pics.has('/radar/img/2026-12-23/violin.webp'));

  a.store.update(VIOLIN, { note: 'try this', done: true });
  await a.store.sync();
  b.store.remove(TOY);
  await b.store.sync();
  await a.store.sync();
  assert.equal(b.store.get(VIOLIN).note, 'try this');
  assert.equal(a.store.get(TOY), null);
});

test('syncing with nothing new writes nothing', async () => {
  const gh = fakeGitHub();
  const { store } = fakeBrowser(gh, { t: 0 });
  await store.save(VIOLIN);
  await store.connect(TOKEN);
  gh.log.length = 0;
  await store.sync();
  assert.deepEqual(gh.log, ['GET /contents/saved.json']);
});

test('a write that loses a race is merged and tried again', async () => {
  const gh = fakeGitHub(), clock = { t: 0 };
  const a = fakeBrowser(gh, clock), b = fakeBrowser(gh, clock);
  await a.store.connect(TOKEN);
  await b.store.connect(TOKEN);
  await a.store.save(VIOLIN);
  await b.store.save(TOY);
  let raced = false;
  gh.beforePut = async (name) => {
    if (raced || name !== 'saved.json') return;
    raced = true;
    await b.store.sync();
  };
  await a.store.sync();
  assert.ok(raced);
  assert.deepEqual(Object.keys(gh.saved()).sort(), [TOY, VIOLIN].sort());
});

test('something saved while a sync is running is not lost', async () => {
  const gh = fakeGitHub();
  const { store } = fakeBrowser(gh, { t: 0 });
  await store.connect(TOKEN);
  await store.save(VIOLIN);
  let once = false;
  gh.beforePut = async (name) => {
    if (once || name !== 'saved.json') return;
    once = true;
    await store.save(TOY);
    store.sync();
  };
  await store.sync();
  assert.deepEqual(Object.keys(gh.saved()).sort(), [TOY, VIOLIN].sort());
});

test('removing can be undone', async () => {
  const gh = fakeGitHub();
  const { store } = fakeBrowser(gh, { t: 0 });
  await store.save(TOY);
  store.update(TOY, { note: 'n' });
  const undo = store.remove(TOY);
  assert.equal(store.get(TOY), null);
  undo();
  assert.equal(store.get(TOY).note, 'n');
});

test('a collection over 1 MB is read through the blob endpoint', async () => {
  const gh = fakeGitHub({ bigFile: true }), clock = { t: 0 };
  const a = fakeBrowser(gh, clock), b = fakeBrowser(gh, clock);
  await a.store.save(TOY);
  await a.store.connect(TOKEN);
  await b.store.connect(TOKEN);
  assert.ok(b.store.get(TOY));
});

test('a bad token, a public repo and being offline are explained, and nothing is lost', async () => {
  const gh = fakeGitHub();
  const { store } = fakeBrowser(gh, { t: 0 });
  await store.save(TOY);
  await assert.rejects(store.connect('wrong'), /did not accept the token/);
  assert.equal(store.connected(), false);
  gh.down = true;
  await assert.rejects(store.connect(TOKEN), /Could not reach GitHub/);
  assert.equal(store.connected(), false);
  assert.ok(store.get(TOY));
  const open = fakeGitHub({ isPrivate: false });
  const other = fakeBrowser(open, { t: 0 });
  await other.store.save(TOY);
  await assert.rejects(other.store.connect(TOKEN), /not private/);
  assert.equal(open.files.size, 0);
});
