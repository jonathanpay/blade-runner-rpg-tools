import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';

/* The campaign store is a plain browser script: give it the two globals it touches
 * and load it, so the tests exercise the real file rather than a copy. */
const source = readFileSync(new URL('../tools/br-campaign.js', import.meta.url), 'utf8');
const jar = new Map();
globalThis.localStorage = {
  getItem: k => (jar.has(k) ? jar.get(k) : null),
  setItem: (k, v) => { if (String(v).length > 5e6) throw new Error('quota'); jar.set(k, String(v)); },
  removeItem: k => jar.delete(k)
};
const events = {};
globalThis.window = {
  addEventListener: (k, fn) => { (events[k] ||= []).push(fn); },
  console
};
new Function(source)();
const C = globalThis.window.BrCampaign;

const reset = () => { jar.clear(); C.purge(); };

test('an empty store reads as a valid Blade Runner campaign', () => {
  reset();
  const db = C.read();
  assert.equal(db.format, 'br-campaign/1');
  assert.equal(C.KEY, 'br-campaign-v1');
  assert.deepEqual(Object.keys(db.entities).sort(), ['case', 'character', 'clue', 'location', 'npc', 'spinner', 'vk-test']);
  assert.equal(C.count(db), 0);
});

test('it is a separate store: its key is its own, and a Coriolis record is ignored', () => {
  reset();
  assert.ok(C.KEY.startsWith('br-'));
  assert.ok(!C.KEY.startsWith('gd-') && !C.KEY.startsWith('ctgd-') && !C.KEY.startsWith('ctth-'));
  jar.set('ctgd-campaign-v1', JSON.stringify({ format: 'ctgd-campaign/1', entities: { npc: { 'npc-x': { name: 'Elsewhere' } } }, links: [] }));
  assert.equal(C.count(C.read()), 0);
  C.upsert('npc', { name: 'Alpha NPC', source: 'sheets' });
  assert.ok(jar.has('br-campaign-v1'));
  assert.equal(JSON.parse(jar.get('ctgd-campaign-v1')).entities.npc['npc-x'].name, 'Elsewhere');
  assert.throws(() => C.importAll({ format: 'ctgd-campaign/1', entities: {} }), /not a Blade Runner campaign/);
});

test('an unknown kind is refused, and every Blade Runner kind is accepted', () => {
  reset();
  assert.equal(C.upsert('mission', { name: 'Alpha job' }), null);
  for (const kind of ['character', 'npc', 'case', 'clue', 'location', 'spinner', 'vk-test']) {
    const e = C.upsert(kind, { name: `Sample ${kind}`, source: 'test' });
    assert.ok(e.id.startsWith(`${kind}-`));
    assert.equal(C.get(kind, e.id).name, `Sample ${kind}`);
  }
  assert.equal(C.count(C.read()), 7);
});

test('entities round-trip with stable ids and their tool of origin', () => {
  reset();
  const site = C.upsert('location', { name: 'Alpha address', source: 'case-file', data: { depth: 3, cleared: false } });
  assert.ok(site.id.startsWith('location-'));
  assert.equal(site.source, 'case-file');
  const again = C.get('location', site.id);
  assert.equal(again.name, 'Alpha address');
  assert.equal(again.data.depth, 3);
  assert.equal(C.all('location').length, 1);
});

test('a write keeps the id, keeps created, and moves updated', async () => {
  reset();
  const first = C.upsert('case', { name: 'Sample case', source: 'case', data: { leagues: 40 } });
  await new Promise(r => setTimeout(r, 15));
  const second = C.patch('case', first.id, { data: { weeks: 6 } });
  assert.equal(second.id, first.id);
  assert.equal(second.created, first.created);
  assert.ok(second.updated >= first.updated);
  assert.equal(second.data.leagues, 40);
  assert.equal(second.data.weeks, 6);
});

test('refs merge instead of replacing, so two tools can point at one entity', () => {
  reset();
  const e = C.upsert('character', { name: 'Sample runner', source: 'sheets', refs: { sheetId: 'sheet-1' } });
  C.patch('character', e.id, { refs: { fleetId: 'fleet-7' } });
  const back = C.get('character', e.id);
  assert.equal(back.refs.sheetId, 'sheet-1');
  assert.equal(back.refs.fleetId, 'fleet-7');
});

test('prototype keys and deep junk never reach the store', () => {
  reset();
  const e = C.upsert('npc', { name: 'x', data: { __proto__: { polluted: true }, constructor: 'nope', ok: 'yes', nested: { a: { b: { c: { d: { e: 1 } } } } } } });
  assert.equal(e.data.ok, 'yes');
  assert.equal(Object.hasOwn(e.data, 'constructor'), false);
  assert.equal({}.polluted, undefined);
  const raw = JSON.parse(localStorage.getItem(C.KEY));
  assert.equal(raw.entities.npc[e.id].data.ok, 'yes');
  assert.equal(JSON.stringify(raw).includes('nope'), false);
  const crafted = { format: C.FORMAT, entities: JSON.parse('{"npc":{"__proto__":{"name":"p"},"npc-ok":{"name":"Fine"}}}'), links: [] };
  C.importAll(crafted);
  assert.equal({}.name, undefined);
  assert.equal(C.get('npc', 'npc-ok').name, 'Fine');
});

test('values are plain JSON: non-finite numbers, functions and symbols are dropped or nulled', () => {
  reset();
  const e = C.upsert('clue', { name: 'Sample clue', data: { n: NaN, inf: Infinity, fn: () => 1, sym: Symbol('s'), list: [1, 'a', null] } });
  assert.equal(e.data.n, null);
  assert.equal(e.data.inf, null);
  assert.equal('fn' in e.data, false);
  assert.equal('sym' in e.data, false);
  assert.deepEqual(e.data.list, [1, 'a', null]);
  assert.doesNotThrow(() => JSON.stringify(C.read()));
});

test('size limits: names, notes and list lengths are capped', () => {
  reset();
  const e = C.upsert('spinner', { name: 'n'.repeat(500), data: { list: Array.from({ length: 500 }, (_, i) => i) } });
  assert.equal(e.name.length, 200);
  assert.equal(e.data.list.length, 200);
  const a = C.upsert('npc', { name: 'A' }), b = C.upsert('npc', { name: 'B' });
  C.link({ kind: 'npc', id: a.id }, { kind: 'npc', id: b.id }, 'r'.repeat(100), 'z'.repeat(900));
  const l = C.linksOf('npc', a.id)[0];
  assert.equal(l.rel.length, 40);
  assert.equal(l.note.length, 500);
});

test('the entity cap holds when a backup is merged in', () => {
  reset();
  const entities = { npc: {} };
  for (let i = 0; i < 450; i++) entities.npc['npc-' + i] = { name: 'N' + i };
  const db = C.importAll({ format: C.FORMAT, entities, links: [] });
  assert.equal(C.count(db), 400);
});

test('links join two entities and survive a re-read', () => {
  reset();
  const npc = C.upsert('npc', { name: 'Alpha', source: 'sheets' });
  const site = C.upsert('location', { name: 'Sample address', source: 'case-file' });
  assert.ok(C.link({ kind: 'npc', id: npc.id }, { kind: 'location', id: site.id }, 'guards'));
  const links = C.linksOf('npc', npc.id);
  assert.equal(links.length, 1);
  assert.equal(links[0].entity.name, 'Sample address');
  assert.equal(links[0].other.kind, 'location');
  assert.equal(C.linksOf('location', site.id)[0].entity.name, 'Alpha');
  C.unlink({ kind: 'npc', id: npc.id }, { kind: 'location', id: site.id }, 'guards');
  assert.equal(C.linksOf('npc', npc.id).length, 0);
});

test('links only join entities that exist, and removing an entity clears its links', () => {
  reset();
  const npc = C.upsert('npc', { name: 'Alpha', source: 'sheets' });
  assert.equal(C.link({ kind: 'npc', id: npc.id }, { kind: 'location', id: 'nope' }, 'guards'), false);
  assert.equal(C.link({ kind: 'npc', id: npc.id }, { kind: 'mission', id: 'x' }, 'guards'), false);
  const ship = C.upsert('character', { name: 'Sample runner', source: 'sheets' });
  C.link({ kind: 'npc', id: npc.id }, { kind: 'character', id: ship.id }, 'crew of');
  C.remove('npc', npc.id);
  assert.equal(C.linksOf('character', ship.id).length, 0);
});

test('subscribers hear about local writes, and a failed write reports false', () => {
  reset();
  let heard = 0;
  const off = C.subscribe(() => heard++);
  C.upsert('npc', { name: 'Alpha', source: 'sheets' });
  assert.equal(heard, 1);
  off();
  C.upsert('npc', { name: 'Beta', source: 'sheets' });
  assert.equal(heard, 1);
  const original = globalThis.localStorage.setItem;
  globalThis.localStorage.setItem = () => { throw new Error('quota'); };
  assert.equal(C.upsert('npc', { name: 'Quota', source: 'sheets' }), null);
  globalThis.localStorage.setItem = original;
});

test('a backup carries every kind and restores either merged or replacing', () => {
  reset();
  C.upsert('npc', { id: 'npc-a', name: 'A', source: 'sheets' });
  C.upsert('clue', { id: 'clue-a', name: 'Sample clue', source: 'case-file', data: { tier: 'alpha' } });
  const backup = JSON.parse(JSON.stringify(C.exportAll()));
  assert.equal(backup.entities.npc['npc-a'].name, 'A');
  reset();
  C.upsert('npc', { id: 'npc-b', name: 'B', source: 'sheets' });
  C.importAll(backup);
  assert.ok(C.get('npc', 'npc-a'));
  assert.ok(C.get('npc', 'npc-b'));
  assert.equal(C.get('clue', 'clue-a').data.tier, 'alpha');
  C.importAll(backup, 'replace');
  assert.ok(C.get('npc', 'npc-a'));
  assert.equal(C.get('npc', 'npc-b'), null);
  assert.throws(() => C.importAll({ format: 'something-else' }), /not a Blade Runner campaign/);
});

test('the debounced saver coalesces keystrokes into one write per kind', async () => {
  reset();
  const save = C.saver(30);
  save('npc', { id: 'npc-z', name: 'R', source: 'sheets', data: { notes: 'a' } });
  save('npc', { id: 'npc-z', name: 'Ra', source: 'sheets', data: { notes: 'ab' } });
  save('npc', { id: 'npc-z', name: 'Raf', source: 'sheets', data: { notes: 'abc' } });
  assert.equal(C.get('npc', 'npc-z'), null);
  await new Promise(r => setTimeout(r, 60));
  assert.equal(C.get('npc', 'npc-z').name, 'Raf');
  assert.equal(C.get('npc', 'npc-z').data.notes, 'abc');
});

test('the store makes no network calls and keeps its storage key out of the voyage tool\'s gd-* space', () => {
  assert.equal(/\b(fetch|XMLHttpRequest|WebSocket|sendBeacon)\b/.test(source), false);
  assert.equal(/["']gd-/.test(source), false);
});
