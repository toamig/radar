// The owner's saved collection: what a saved item is, where it is filed, how two
// devices merge, and how any item reads back once its issue has been pruned.
// Pure functions only (no DOM, no storage), so tests/saved.test.mjs covers them.
//
// A record keeps a full copy of the item as it was printed, because the issue it
// came from is deleted after a week.

/** Where a saved item is filed. New saves are filed by what they are; the owner can move them. */
export const SHELVES = [
  { id: 'try', name: 'To try', blurb: 'Things to do with your own hands.' },
  { id: 'learn', name: 'To learn', blurb: 'Concepts, lessons and research to understand properly.' },
  { id: 'ideas', name: 'Ideas', blurb: 'Games, tools and tricks worth borrowing from.' },
  { id: 'keep', name: 'Worth keeping', blurb: 'News and releases to come back to.' },
];
const SHELF_IDS = new Set(SHELVES.map((s) => s.id));

const SECTIONS = ['story', 'spark', 'lab', 'learn', 'try', 'also'];
const KEY = new RegExp(`^(\\d{4}-\\d{2}-\\d{2})/(${SECTIONS.join('|')})/([a-z0-9][a-z0-9-]*)$`);
const TOMBSTONE_DAYS = 180;

export const keyOf = (date, section, id) => `${date}/${section}/${id}`;
export function splitKey(key) {
  const m = KEY.exec(key);
  return m ? { date: m[1], section: m[2], id: m[3] } : null;
}

/** The item a key points at, taken from its full issue. Ticker lines have no id, so theirs is a position. */
export function findItem(issue, key) {
  const k = splitKey(key);
  if (!k || issue?.date !== k.date) return null;
  if (k.section === 'story') return issue.blocks.find((b) => b.id === k.id) ?? null;
  if (k.section === 'spark') return issue.sparks.find((s) => s.id === k.id) ?? null;
  if (k.section === 'lab') return issue.lab.find((p) => p.id === k.id) ?? null;
  if (k.section === 'learn') return issue.learn ?? null;
  if (k.section === 'try') return issue.tryThis ?? null;
  return issue.ticker[Number(k.id) - 1] ?? null;
}

export function shelfFor(section, item) {
  if (section === 'try' || item.kind === 'action') return 'try';
  if (section === 'learn' || section === 'lab' || item.kind === 'lesson') return 'learn';
  if (section === 'spark') return 'ideas';
  return 'keep';
}

/** A new record for an item, or null when the issue does not hold it. */
export function snapshot(issue, key, now) {
  const item = findItem(issue, key);
  if (!item) return null;
  return {
    key,
    number: issue.number,
    shelf: shelfFor(splitKey(key).section, item),
    done: false,
    note: '',
    savedAt: now,
    updatedAt: now,
    img: false,
    item,
  };
}

/** What stays behind when an item is removed, so the removal reaches other devices. */
export const tombstone = (key, now) => ({ key, deleted: true, updatedAt: now });

/** One record from storage or from the sync repo, checked and in a fixed shape; null when unusable. */
export function readRecord(raw) {
  if (!raw || typeof raw !== 'object' || !splitKey(raw.key) || !Number.isFinite(raw.updatedAt)) return null;
  if (raw.deleted) return tombstone(raw.key, raw.updatedAt);
  if (!raw.item || typeof raw.item !== 'object') return null;
  return {
    key: raw.key,
    number: Number(raw.number) || 0,
    shelf: SHELF_IDS.has(raw.shelf) ? raw.shelf : shelfFor(splitKey(raw.key).section, raw.item),
    done: raw.done === true,
    note: typeof raw.note === 'string' ? raw.note.slice(0, 4000) : '',
    savedAt: Number.isFinite(raw.savedAt) ? raw.savedAt : raw.updatedAt,
    updatedAt: raw.updatedAt,
    img: raw.img === true,
    item: raw.item,
  };
}

/** A collection is a map of key to record. Unusable entries are dropped. */
export function parse(text) {
  let raw;
  try { raw = JSON.parse(text || '{}'); } catch { return {}; }
  const out = {};
  for (const entry of Object.values(raw?.items ?? {})) {
    const rec = readRecord(entry);
    if (rec) out[rec.key] = rec;
  }
  return out;
}

/** The stored form: sorted by key, so equal collections are equal text. */
export function serialize(items) {
  const sorted = Object.fromEntries(Object.keys(items).sort().map((k) => [k, items[k]]));
  return `${JSON.stringify({ version: 1, items: sorted }, null, 1)}\n`;
}

/** Join two copies of the collection: for each key, the later change wins. */
export function merge(a, b, now) {
  const out = {};
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = a[key], y = b[key];
    let rec = !x ? y : !y ? x : y.updatedAt > x.updatedAt ? y : x;
    if (rec.deleted && now - rec.updatedAt > TOMBSTONE_DAYS * 86400_000) continue;
    // The picture's upload is a fact about storage, not an edit, so either side knowing it is enough.
    if (!rec.deleted && !rec.img && (x?.img || y?.img)) rec = { ...rec, img: true };
    out[key] = rec;
  }
  return out;
}

export const live = (items) => Object.values(items).filter((r) => !r.deleted).sort((a, b) => b.savedAt - a.savedAt);

/** The picture an item was printed with: its path under the site, and its name in the sync repo. */
export function picture(rec) {
  const src = rec.item.image?.src ?? rec.item.art;
  if (typeof src !== 'string' || !/^(img|art)\/\d{4}-\d{2}-\d{2}\/[a-z0-9-]+\.(webp|svg)$/.test(src)) return null;
  const [, date, file] = src.split('/');
  return {
    src,
    remote: `img/${date}-${file}`,
    type: src.endsWith('.svg') ? 'image/svg+xml' : 'image/webp',
    alt: rec.item.image?.alt ?? rec.item.artAlt ?? '',
    credit: rec.item.image?.credit ?? '',
  };
}

const KIND = {
  news: 'News', release: 'Release', lesson: 'Lesson', action: 'Do this', trend: 'Trend',
  game: 'Game', concept: 'Concept', devlog: 'Devlog', technique: 'Technique', tool: 'Tool', experiment: 'Experiment',
  paper: 'Paper', preprint: 'Preprint', thesis: 'Thesis', report: 'Lab report', talk: 'Talk',
};

/** The face of a saved item: the same few fields whatever section it came from. */
export function face(rec) {
  const { section, date } = splitKey(rec.key);
  const it = rec.item;
  const links = [...(it.sources ?? it.links ?? []), ...(it.url ? [{ label: it.source ?? it.where ?? 'Source', url: it.url }] : [])]
    .filter((l) => /^https:\/\//.test(l.url));
  return {
    section,
    date,
    lane: ['gamedev', 'ai', 'both'].includes(it.lane) ? it.lane : 'both',
    kind: section === 'learn' ? 'Learn one thing' : section === 'try' ? 'Try this' : section === 'also' ? 'Also moving' : KIND[it.kind] ?? 'Story',
    title: it.question ?? it.headline ?? it.title ?? it.text ?? 'Untitled',
    gist: it.answer ?? it.gist ?? it.hook ?? it.result ?? '',
    links,
  };
}

const number = (v) => (typeof v === 'number' ? v.toLocaleString('en-US', { maximumFractionDigits: 2 }) : String(v));

/**
 * The whole item as an ordered list of plain sections, for reading it after its
 * issue is gone. Each section has a `type` and only text inside:
 *   text {title?, text}, points {title?, items}, pairs {title?, ordered?, items: [{title, text, url?}]},
 *   table {head, rows}, stats {items}, code {lang, code}, quote {text, by}.
 */
export function sections(rec) {
  const { section } = splitKey(rec.key);
  const it = rec.item;
  const out = [];
  const text = (v, title) => { for (const t of [v].flat()) if (t) out.push({ type: 'text', title, text: t }); };
  const pairs = (items, more = {}) => { if (items?.length) out.push({ type: 'pairs', items, ...more }); };
  const diagram = (d) => {
    if (!d?.nodes?.length) return;
    pairs(d.nodes.map((n) => ({ title: n.label, text: n.note ?? '' })), { title: 'How it fits together', ordered: d.layout === 'flow' || d.layout === 'cycle' });
    text(d.caption);
  };

  if (section === 'lab') {
    text(`${it.title}. ${it.authors}. ${it.where}.`, 'The paper');
    text(it.problem, 'The problem');
    text(it.idea, 'The idea');
    text(it.result, 'The result');
    text(it.useIt, 'Use it');
  } else if (section === 'spark') {
    text(it.signal, 'Why it is rising');
    text(it.hook, 'What makes it catch');
    text(it.borrow, 'Borrow this');
  } else if (section === 'learn') {
    text(it.analogy, 'Think of it like this');
    text(it.body);
    diagram(it.diagram);
  } else if (section === 'try') {
    text(it.time, 'Takes');
    text(it.needs, 'You need');
    pairs(it.steps, { ordered: true });
    if (it.code) out.push({ type: 'code', lang: it.code.lang, code: it.code.code });
    text(it.check, 'You know it worked when');
  } else if (section === 'story') {
    text(it.background, 'Context');
    if (it.name) text(it.what, it.name);
    text(it.intro);
    if (it.quote) out.push({ type: 'quote', text: it.quote, by: [it.speaker, it.role].filter(Boolean).join(', ') });
    text(it.context);
    const stats = [...(it.stats ?? []), ...(it.stat ? [it.stat] : [])];
    if (stats.length) out.push({ type: 'stats', items: stats });
    if (it.series) pairs(it.series.map((s) => ({ title: s.label, text: `${number(s.value)} ${it.unit}` })));
    if (it.rows) out.push({ type: 'table', head: ['', it.left, it.right], rows: it.rows.map((r) => [r.aspect, r.left, r.right]) });
    pairs(it.steps, { ordered: true });
    pairs(it.events?.map((e) => ({ title: e.when, text: e.text })));
    pairs(it.items);
    if (it.nodes) diagram(it);
    if (typeof it.code === 'string') out.push({ type: 'code', lang: it.lang, code: it.code });
    text(it.explain);
    text(it.body);
    if (it.points?.length) out.push({ type: 'points', items: it.points });
    pairs(it.facts?.map((f) => ({ title: f.k, text: f.v })));
    diagram(it.diagram);
    text(it.tryIt, 'Try it');
    text(it.verdict);
    text(it.note);
    if (it.youtubeId) text(`[Watch the video](https://www.youtube.com/watch?v=${it.youtubeId})`);
    text(it.deep, 'Technical details');
    text(it.why, 'Why it matters');
  }
  text(it.forYou, 'For you');
  pairs(it.terms?.map((t) => ({ title: t.term, text: t.def })), { title: 'Words to know' });
  // A title over several paragraphs in a row is said once.
  return out.map((s, i) => (s.title && i > 0 && out[i - 1].title === s.title ? { ...s, title: undefined } : s));
}

/** Every word of a record in one lowercase string, for the search box. */
export function haystack(rec) {
  const words = [];
  const walk = (v) => {
    if (typeof v === 'string') words.push(v);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(face(rec));
  walk(sections(rec));
  words.push(rec.note);
  return words.join(' ').toLowerCase();
}

/** The records a view shows. `shelf` is a shelf id, 'all' (everything not done) or 'done'. */
export function select(records, { shelf = 'all', lane = '', q = '' } = {}) {
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  return records.filter((r) => {
    if (shelf === 'done' ? !r.done : r.done) return false;
    if (shelf !== 'all' && shelf !== 'done' && r.shelf !== shelf) return false;
    const l = face(r).lane;
    if (lane && l !== lane && l !== 'both') return false;
    if (!terms.length) return true;
    const hay = haystack(r);
    return terms.every((t) => hay.includes(t));
  });
}
