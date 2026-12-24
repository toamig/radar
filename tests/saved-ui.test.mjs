// The Save buttons and the Saved page, run against the built HTML in a simulated DOM.
// Needs `npm run build` first.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';

const root = new URL('../', import.meta.url);
const file = (p) => new URL(p, root);
assert.ok(existsSync(file('dist/saved/index.html')), 'run `npm run build` first');
const newest = readdirSync(file('dist/issues/')).sort().at(-1);
const bundle = async (name) => (await build({
  entryPoints: [file(`src/kit/${name}.ts`).pathname.replace(/^\/([A-Za-z]:)/, '$1')],
  bundle: true, write: false, format: 'iife', define: { 'import.meta.env.BASE_URL': '"/radar"' },
})).outputFiles[0].text;
const [client, page] = await Promise.all([bundle('saved-client'), bundle('saved-page')]);
const settle = () => new Promise((r) => setTimeout(r, 20));

/** Open a built page with the owner's scripts running and only this site's files reachable. */
async function open(path, scripts, items) {
  const dom = new JSDOM(readFileSync(file(`dist/${path}index.html`), 'utf8'), { url: `https://toamig.com/radar/${path}`, runScripts: 'outside-only' });
  const w = dom.window;
  const requests = [];
  w.document.documentElement.classList.add('tuning');
  w.fetch = async (url) => {
    requests.push(String(url));
    const f = file(`dist/${String(url).replace('/radar/', '')}`);
    return existsSync(f) ? new Response(readFileSync(f)) : new Response(null, { status: 404 });
  };
  w.URL.createObjectURL = () => 'blob:picture';
  w.confirm = () => true;
  if (items) w.localStorage.setItem('radar-saved', items);
  for (const s of scripts) w.eval(s);
  await settle();
  const stored = () => Object.values(JSON.parse(w.localStorage.getItem('radar-saved') ?? '{"items":{}}').items);
  return { w, d: w.document, requests, stored, close: async () => { await settle(); w.close(); } };
}

async function saveEverything() {
  const p = await open('', [client]);
  const buttons = [...p.d.querySelectorAll('.save-btn')];
  assert.ok(buttons.length > 10);
  for (const b of buttons) { b.click(); await settle(); }
  return { ...p, buttons };
}

test('every Save button on the newest issue saves its item, and unsaves it', async () => {
  const { d, w, buttons, stored, requests, close } = await saveEverything();
  for (const b of buttons) {
    assert.equal(b.getAttribute('aria-pressed'), 'true', b.dataset.save);
    assert.equal(b.textContent, 'Saved');
  }
  assert.equal(stored().length, buttons.length);
  assert.equal(d.querySelector('.saved-count').textContent, String(buttons.length));
  assert.equal(requests.filter((r) => r.includes(newest)).length, 1, 'the issue is fetched once');
  assert.ok(requests.every((r) => r.startsWith('/radar/')), 'nothing leaves the site without a token');
  buttons[0].click();
  assert.equal(buttons[0].getAttribute('aria-pressed'), 'false');
  assert.equal(w.document.querySelector('.saved-count').textContent, String(buttons.length - 1));
  await close();
});

test('the Saved page shows everything, and its controls work', async () => {
  const first = await saveEverything();
  const items = first.w.localStorage.getItem('radar-saved');
  await first.close();
  const { d, w, stored, close } = await open('saved/', [client, page], items);
  const cards = () => [...d.querySelectorAll('.sv-card')];
  const total = first.buttons.length;
  const count = (id) => Number(d.querySelector(`[data-count="${id}"]`).textContent);
  const pick = (name, value) => { const r = d.querySelector(`input[name="${name}"][value="${value}"]`); r.checked = true; r.dispatchEvent(new w.Event('input', { bubbles: true })); };
  const press = (root, text) => [...root.querySelectorAll('button')].find((b) => b.textContent === text).click();

  assert.equal(d.querySelector('.saved-app').hidden, false);
  assert.equal(d.querySelector('.saved-closed').hidden, true);
  assert.equal(cards().length, total);
  assert.equal(count('all'), total);
  assert.equal(['try', 'learn', 'ideas', 'keep'].reduce((n, s) => n + count(s), 0), total);
  for (const c of cards()) {
    assert.ok(c.querySelector('h3').textContent.length > 0);
    assert.ok(c.querySelector('.srcs a').href.startsWith('https://'));
    assert.ok(!c.textContent.includes('undefined') && !c.textContent.includes('**'), c.textContent);
  }
  assert.ok(d.querySelector('.sv-pic img'), 'pictures load');

  pick('shelf', 'ideas');
  assert.equal(cards().length, count('ideas'));
  pick('shelf', 'all');

  const note = cards()[0].querySelector('textarea');
  note.value = 'zebra plan';
  note.dispatchEvent(new w.Event('change'));
  const q = d.getElementById('sv-q');
  q.value = 'zebra';
  q.dispatchEvent(new w.Event('input', { bubbles: true }));
  assert.equal(cards().length, 1);

  press(cards()[0], 'Done');
  assert.equal(cards().length, 0);
  assert.match(d.getElementById('sv-list').textContent, /Nothing matches/);
  pick('shelf', 'done');
  assert.equal(cards().length, 1);
  const move = cards()[0].querySelector('select');
  move.value = 'try';
  move.dispatchEvent(new w.Event('change'));
  assert.equal(stored().find((r) => r.note).shelf, 'try');

  press(cards()[0], 'Remove');
  assert.equal(cards().length, 0);
  press(d.getElementById('sv-status'), 'Undo');
  assert.equal(cards().length, 1);
  assert.equal(cards()[0].querySelector('textarea').value, 'zebra plan');
  await close();
});

test('an empty collection says what to do, and sync starts switched off', async () => {
  const { d, w, close } = await open('saved/', [client, page]);
  assert.match(d.getElementById('sv-lead').textContent, /press Save/);
  assert.equal(d.getElementById('sv-tools').hidden, true);
  assert.match(d.getElementById('sv-sync-state').textContent, /^Off/);
  d.getElementById('sv-connect').dispatchEvent(new w.Event('submit', { cancelable: true }));
  await settle();
  assert.match(d.getElementById('sv-sync-state').textContent, /Paste a token/);
  await close();
});
