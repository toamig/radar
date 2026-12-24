import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { Issue } from '../src/kit/schema.mjs';
import { face, findItem, haystack, keyOf, merge, parse, picture, sections, select, serialize, shelfFor, snapshot, splitKey, tombstone } from '../src/kit/saved.mjs';

const dir = new URL('../data/issues/', import.meta.url);
const issues = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => Issue.parse(JSON.parse(readFileSync(new URL(f, dir), 'utf8'))));
const keysIn = (i) => [
  ...i.blocks.map((b) => keyOf(i.date, 'story', b.id)),
  ...i.sparks.map((s) => keyOf(i.date, 'spark', s.id)),
  ...i.lab.map((p) => keyOf(i.date, 'lab', p.id)),
  ...(i.learn ? [keyOf(i.date, 'learn', 'learn')] : []),
  ...(i.tryThis ? [keyOf(i.date, 'try', 'try')] : []),
  ...i.ticker.map((_, n) => keyOf(i.date, 'also', String(n + 1))),
];
const all = issues.flatMap((i) => keysIn(i).map((key) => ({ issue: i, key, rec: snapshot(i, key, 1000) })));

// Fields that lay an item out or point at files, and so are not words a reader would miss
// (takeaway and plain are older names for the gist, which the site shows instead).
const LAYOUT = new Set(['id', 'lane', 'size', 'ink', 'texture', 'format', 'variant', 'kind', 'level', 'maturity', 'from', 'seenIn', 'src', 'art', 'layout', 'youtubeId', 'credit', 'creditUrl', 'alt', 'artAlt', 'fit', 'links', 'date', 'left', 'right', 'takeaway', 'plain']);
function* words(node, key = '') {
  if (typeof node === 'string') yield [key, node];
  else if (Array.isArray(node)) for (const v of node) yield* words(v, key);
  else if (node && typeof node === 'object') for (const [k, v] of Object.entries(node)) if (!LAYOUT.has(k)) yield* words(v, k);
}

test('every item of every kept issue can be saved and still reads in full', () => {
  assert.ok(all.length > 0);
  for (const { key, rec } of all) {
    assert.ok(rec, `${key} has a record`);
    const f = face(rec);
    assert.ok(f.title && f.title !== 'Untitled', `${key} has a title`);
    assert.ok(f.links.length > 0, `${key} keeps a link to its source`);
    const shown = JSON.stringify([f, sections(rec)]);
    for (const [field, value] of words(rec.item)) {
      const text = JSON.stringify(value).slice(1, -1);
      assert.ok(shown.includes(text), `${key}: "${field}" is lost (${value.slice(0, 60)})`);
    }
  }
});

test('keys round-trip and bad ones are refused', () => {
  assert.deepEqual(splitKey('2026-12-23/story/unreal-6'), { date: '2026-12-23', section: 'story', id: 'unreal-6' });
  for (const bad of ['', '2026-12-23/other/x', '__proto__', '2026-12-23/story/../x', null]) assert.equal(splitKey(bad), null);
  assert.equal(findItem(issues[0], '1999-01-01/story/x'), null);
  assert.equal(snapshot(issues[0], keyOf(issues[0].date, 'also', '99'), 1), null);
});

test('new saves are filed by what they are', () => {
  assert.equal(shelfFor('try', {}), 'try');
  assert.equal(shelfFor('story', { kind: 'action' }), 'try');
  assert.equal(shelfFor('story', { kind: 'lesson' }), 'learn');
  assert.equal(shelfFor('lab', { kind: 'paper' }), 'learn');
  assert.equal(shelfFor('spark', { kind: 'game' }), 'ideas');
  assert.equal(shelfFor('story', { kind: 'release' }), 'keep');
  assert.equal(shelfFor('also', {}), 'keep');
});

test('stored text reads back the same, and broken entries are dropped', () => {
  const items = Object.fromEntries(all.slice(0, 5).map(({ key, rec }) => [key, rec]));
  assert.equal(serialize(parse(serialize(items))), serialize(items));
  assert.deepEqual(parse('not json'), {});
  assert.deepEqual(parse(''), {});
  const [{ key, rec }] = all;
  const mixed = parse(JSON.stringify({ items: { [key]: rec, a: { key: 'nope', updatedAt: 1 }, b: null, c: { key, deleted: false } } }));
  assert.deepEqual(Object.keys(mixed), [key]);
  assert.equal(parse(JSON.stringify({ items: { [key]: { ...rec, shelf: 'x', note: 5, done: 'yes' } } }))[key].done, false);
});

test('merging keeps the later change, removals included', () => {
  const [{ key, rec }] = all;
  const noted = { ...rec, note: 'mine', updatedAt: 2000 };
  assert.equal(merge({ [key]: rec }, { [key]: noted }, 3000)[key].note, 'mine');
  assert.equal(merge({ [key]: noted }, { [key]: rec }, 3000)[key].note, 'mine');
  assert.equal(merge({ [key]: noted }, { [key]: tombstone(key, 2500) }, 3000)[key].deleted, true);
  assert.equal(merge({ [key]: tombstone(key, 1500) }, { [key]: noted }, 3000)[key].note, 'mine');
  // Knowing the picture was uploaded survives an edit made elsewhere.
  assert.equal(merge({ [key]: { ...rec, img: true } }, { [key]: noted }, 3000)[key].img, true);
  // Old removals are forgotten in the end.
  assert.deepEqual(merge({ [key]: tombstone(key, 0) }, {}, 200 * 86400_000), {});
});

test('views filter by shelf, lane, done and words', () => {
  const records = all.map(({ rec }) => rec);
  assert.equal(select(records).length, records.length);
  assert.equal(select(records, { shelf: 'done' }).length, 0);
  const one = { ...records[0], done: true, note: 'Remember the Violin' };
  assert.deepEqual(select([one], { shelf: 'done', q: 'violin remember' }), [one]);
  assert.equal(select([one]).length, 0);
  for (const r of select(records, { lane: 'gamedev' })) assert.notEqual(face(r).lane, 'ai');
  const title = face(records[0]).title.split(' ')[0].toLowerCase();
  assert.ok(select(records, { q: title }).includes(records[0]));
  assert.ok(haystack(records[0]).includes(title));
});

test('pictures come only from the site’s own folders', () => {
  const rec = { item: { image: { src: 'img/2026-12-23/violin.webp', alt: 'a', credit: 'c' } } };
  assert.equal(picture(rec).remote, 'img/2026-12-23-violin.webp');
  for (const src of ['https://evil.example/x.webp', '../secret.webp', 'img/2026-12-23/../x.webp']) assert.equal(picture({ item: { image: { src } } }), null);
  assert.equal(picture({ item: {} }), null);
});
