// The Saved page: shelves, search, notes, and the sync settings. Loaded only in tune mode.
// Saved text is built as DOM nodes from inline.ts tokens, never as HTML.
import { inline } from './inline';
import { explain, store, syncSoon } from './saved-browser';
import { SHELVES, face, sections, select } from './saved.mjs';
import { laneName } from './site';

type Child = Node | string | null | undefined | false;
const h = (tag: string, attrs: Record<string, string> = {}, ...children: (Child | Child[])[]) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...children.flat().filter((c): c is Node | string => !!c));
  return el;
};
const link = (href: string, ...children: Child[]) => h('a', { href, target: '_blank', rel: 'noopener' }, ...children);
const rich = (src: string) => inline(src).map((t) =>
  t.t === 'text' ? t.v : t.t === 'a' ? link(t.href, t.v) : h(t.t === 'b' ? 'strong' : 'code', {}, t.v));
const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const list = $('sv-list'), status = $('sv-status'), tools = $<HTMLFormElement>('sv-tools');
const opened = new Set<string>();
const pictures = new Map<string, Promise<string | null>>();

function reading(s: any): Child[] {
  const title = s.title && h('h4', {}, ...rich(s.title));
  if (s.type === 'text') return [title, h('p', {}, ...rich(s.text))];
  if (s.type === 'points') return [title, h('ul', {}, s.items.map((p: string) => h('li', {}, ...rich(p))))];
  if (s.type === 'stats') return [h('dl', { class: 'sv-stats' }, s.items.map((x: any) => h('div', {}, h('dt', {}, x.value), h('dd', {}, ...rich(x.label)))))];
  if (s.type === 'code') return [h('div', { class: 'codebox', 'data-lang': s.lang }, h('pre', {}, h('code', {}, s.code)))];
  if (s.type === 'quote') return [h('blockquote', {}, h('p', {}, s.text), h('cite', {}, s.by))];
  if (s.type === 'table') {
    return [h('div', { class: 'sv-table' }, h('table', {},
      h('thead', {}, h('tr', {}, s.head.map((c: string) => h('th', { scope: 'col' }, c)))),
      h('tbody', {}, s.rows.map((r: string[]) => h('tr', {}, r.map((c, i) => h(i ? 'td' : 'th', i ? {} : { scope: 'row' }, ...rich(c)))))),
    ))];
  }
  return [title, h(s.ordered ? 'ol' : 'ul', {}, s.items.map((x: any) =>
    h('li', {}, x.url ? link(x.url, h('b', {}, ...rich(x.title))) : h('b', {}, ...rich(x.title)), x.text && ' ', ...(x.text ? rich(x.text) : []))))];
}

function card(rec: any) {
  const f = face(rec);
  const el = h('article', { class: 'sv-card', 'data-lane': f.lane });
  const pic = h('div', { class: 'sv-pic', hidden: '' });
  if (!pictures.has(rec.key)) pictures.set(rec.key, store.pictureUrl(rec));
  pictures.get(rec.key)!.then((url) => {
    if (!url) return;
    pic.append(h('img', { src: url, alt: rec.item.image?.alt ?? rec.item.artAlt ?? '' }));
    pic.hidden = false;
  });

  const parts = sections(rec);
  const full = h('details', { class: 'fold sv-full' }, h('summary', {}, 'Read it all'), h('div', { class: 'sv-text' }, ...parts.flatMap(reading))) as HTMLDetailsElement;
  full.open = opened.has(rec.key);
  full.addEventListener('toggle', () => { if (full.open) opened.add(rec.key); else opened.delete(rec.key); });

  const note = h('textarea', { rows: '2', placeholder: 'Why you kept it, or what to do with it', 'aria-label': `Note on ${f.title}`, maxlength: '4000' }) as HTMLTextAreaElement;
  note.value = rec.note;
  note.addEventListener('change', () => change(() => store.update(rec.key, { note: note.value.trim() }), 'Note saved.', false));

  const move = h('select', { 'aria-label': `Shelf for ${f.title}` }, SHELVES.map((s) => h('option', { value: s.id }, s.name))) as HTMLSelectElement;
  move.value = rec.shelf;
  move.addEventListener('change', () => change(() => store.update(rec.key, { shelf: move.value }), `Moved to ${SHELVES.find((s) => s.id === move.value)!.name}.`));
  const done = h('button', { type: 'button' }, rec.done ? 'Put back' : 'Done');
  done.addEventListener('click', () => change(() => store.update(rec.key, { done: !rec.done }), rec.done ? 'Back on its shelf.' : 'Moved to Done.'));
  const gone = h('button', { type: 'button' }, 'Remove');
  gone.addEventListener('click', () => {
    let undo = () => {};
    change(() => { undo = store.remove(rec.key); }, 'Removed.');
    const back = h('button', { type: 'button' }, 'Undo');
    back.addEventListener('click', () => change(undo, 'Back where it was.'));
    status.append(' ', back);
  });

  el.append(pic, h('div', { class: 'sv-body' },
    h('p', { class: 'sv-meta' }, h('span', { class: 'lane', 'data-lane': f.lane }, laneName(f.lane as any)), h('span', { class: 'kind-tag' }, f.kind),
      h('span', { class: 'sv-from' }, `No. ${rec.number}, ${day(f.date)}`)),
    h('h3', { class: 'display' }, ...rich(f.title)),
    f.gist && h('p', { class: 'sv-gist' }, ...rich(f.gist)),
    parts.length > 0 && full,
    h('p', { class: 'srcs' }, h('span', {}, 'Sources'), ...f.links.map((l: any) => link(l.url, l.label))),
    note,
    h('div', { class: 'sv-acts' }, move, done, gone),
  ));
  return el;
}

const view = () => {
  const data = new FormData(tools);
  return { shelf: String(data.get('shelf') ?? 'all'), lane: String(data.get('lane') ?? ''), q: $<HTMLInputElement>('sv-q').value };
};

function render() {
  const records = store.records();
  const v = view();
  document.querySelectorAll<HTMLElement>('[data-count]').forEach((b) => {
    b.textContent = String(select(records, { ...v, shelf: b.dataset.count! }).length);
  });
  const waiting = records.filter((r) => !r.done).length;
  $('sv-lead').textContent = records.length === 0
    ? 'Nothing here yet. Open an issue and press Save on anything you want to keep.'
    : `${waiting} waiting, ${records.length - waiting} done. Each one is a full copy, so it stays after its issue is gone.`;
  tools.hidden = records.length === 0;

  const shown = select(records, v);
  const shelves = v.shelf === 'all' ? SHELVES.map((s) => ({ ...s, items: shown.filter((r) => r.shelf === s.id) })).filter((s) => s.items.length) : [{ name: '', blurb: '', items: shown }];
  list.replaceChildren(...shelves.filter((s) => s.items.length).map((s) => h('section', { class: 'sv-shelf' },
    s.name && h('header', {}, h('h2', { class: 'display' }, s.name), h('p', {}, s.blurb)),
    h('div', { class: 'sv-grid' }, s.items.map(card)))));
  if (records.length > 0 && shown.length === 0) list.append(h('p', { class: 'sv-none' }, 'Nothing matches here.'));
}

/** Make a change, say what happened, redraw, and send it on. */
function change(act: () => void, message: string, redraw = true) {
  try { act(); } catch (e) { status.textContent = explain(e); return; }
  status.textContent = message;
  if (redraw) render();
  syncSoon(syncState);
}

const syncText = $('sv-sync-state'), form = $<HTMLFormElement>('sv-connect'), off = $<HTMLButtonElement>('sv-disconnect');
function syncState(error?: string) {
  const on = store.connected();
  form.hidden = on;
  off.hidden = !on;
  syncText.textContent = error ?? (on
    ? `On. Last synced at ${new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}.`
    : 'Off. Your saves are only in this browser, and clearing its data would delete them.');
}
/** Sync now, and redraw only if it brought something in. */
async function syncNow() {
  const before = JSON.stringify(store.records());
  try { await store.sync(); syncState(); } catch (e) { syncState(explain(e)); }
  // Never redraw under someone writing a note.
  if (JSON.stringify(store.records()) !== before && !list.contains(document.activeElement)) render();
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = $<HTMLInputElement>('sv-token');
  const button = form.querySelector('button')!;
  button.disabled = true;
  syncText.textContent = 'Connecting.';
  try {
    await store.connect(input.value);
    input.value = '';
    syncState();
    render();
  } catch (err) { syncState(explain(err)); }
  button.disabled = false;
});
off.addEventListener('click', () => { store.disconnect(); syncState(); });
tools.addEventListener('input', render);
tools.addEventListener('submit', (e) => e.preventDefault());

document.querySelector<HTMLElement>('.saved-app')!.hidden = false;
document.querySelector<HTMLElement>('.saved-closed')!.hidden = true;
render();
syncState();
if (store.connected()) { syncText.textContent = 'Syncing.'; syncNow(); }
