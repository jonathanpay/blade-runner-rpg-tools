import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as M from '../tools/br-screen/model.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const sample = M.validateData(JSON.parse(readFileSync(path.join(here, '../tools/br-screen/data/sample.json'), 'utf8')));
const seq = (...xs) => { let i = 0; return () => xs[i++ % xs.length]; };

test('validator keeps good tables and drops bad ones', () => {
  const d = M.validateData({ format: M.DATA_FORMAT, tables: { 'a.b': { dice: 'D6', rows: [{ lo: 1, hi: 6, n: 'x' }] }, '__proto__': { dice: 'D6', rows: [{ lo: 1, hi: 6, n: 'x' }] }, 'bad id': { dice: 'D6', rows: [{ lo: 1, hi: 6, n: 'x' }] }, nodice: { rows: [{ lo: 1, hi: 6, n: 'x' }] }, norows: { dice: 'D6', rows: [{ lo: 3, hi: 1, n: 'x' }] } }, reference: [{ title: 't', text: 'x' }, { text: 4 }] });
  assert.deepEqual(Object.keys(d.tables), ['a.b']); assert.equal(d.reference.length, 1);
  assert.throws(() => M.validateData({ format: 'x' }));
});
test('rolling follows ranges, chains and repeats', () => {
  const r = M.rollTable(sample, 'sample.theme', seq(0)); // roll 1
  assert.equal(r.roll, 1); assert.equal(r.parts.length, 1); assert.equal(r.parts[0].id, 'sample.detail');
  const mid = M.rollTable(sample, 'sample.theme', seq(0.7)); assert.equal(mid.roll, 5); assert.equal(mid.parts.length, 0);
  const twice = M.rollTable(sample, 'sample.theme', seq(0.99, 0, 0)); // 6 then two more
  assert.equal(twice.roll, 6); assert.equal(twice.parts.length, 2);
  assert.equal(M.rollTable(sample, 'nope'), null); assert.equal(M.rollTable(null, 'x'), null);
  assert.equal(M.flatten(r).length, 2);
});
test('a table that chains to itself stops', () => {
  const d = M.validateData({ format: M.DATA_FORMAT, tables: { loop: { dice: 'D6', rows: [{ lo: 1, hi: 6, n: 'again', again: 3 }] } } });
  const r = M.rollTable(d, 'loop', seq(0)); assert.ok(M.flatten(r).length <= 40);
});
test('coverage finds gaps and overlaps', () => {
  assert.equal(M.coverage(sample.tables['sample.theme']).ok, true);
  const gap = M.coverage({ dice: 'D6', rows: [{ lo: 1, hi: 3 }, { lo: 3, hi: 5 }] });
  assert.deepEqual(gap.missing, [6]); assert.deepEqual(gap.doubled, [3]);
});
test('groups list tables by group', () => { assert.equal(M.groups(sample).Sample.length, 2); assert.deepEqual(M.groups(null), {}); });
test('Chinyen ledger', () => {
  const L = []; M.addEntry(L, 5, 'start'); M.addEntry(L, -2, 'drink'); assert.equal(M.balance(L), 3);
  assert.equal(M.addEntry(L, 0), null); assert.equal(M.addEntry(L, 'x'), null);
  assert.equal(M.canSpend(L, 3), true); assert.equal(M.canSpend(L, 4), false);
  assert.equal(L[0].note, 'drink');
});
test('Heat', () => { assert.equal(M.clampHeat(9), 6); assert.equal(M.clampHeat(-1), 1); assert.equal(M.heatAfterShift(1), 1); assert.equal(M.heatAfterShift(4), 3); });
test('saved state is sanitised', () => {
  const s = M.sanitiseState({ heat: 99, ledgers: { 'character|a': { name: 'A', entries: [{ amount: 5000, note: 'x' }, { amount: 'bad' }] }, '__proto__': { entries: [] }, 'bad key!': {} }, log: [{ text: 'ok' }, { text: 4 }], pins: [{ text: 'p' }] });
  assert.equal(s.heat, 6); assert.deepEqual(Object.keys(s.ledgers), ['character|a']); assert.equal(s.ledgers['character|a'].entries[0].amount, 1000); assert.equal(s.ledgers['character|a'].entries.length, 1);
  assert.equal(s.log.length, 1); assert.equal(M.sanitiseState(null).heat, 1);
  const st = M.emptyState(); M.logLine(st, 'hi'); assert.equal(st.log[0].text, 'hi');
});
test('the real private pack validates and covers every roll when present', { skip: !process.env.BR_DATA || !existsSync(path.join(process.env.BR_DATA || '', 'br-screen-data.private.json')) }, () => {
  const d = M.validateData(JSON.parse(readFileSync(path.join(process.env.BR_DATA, 'br-screen-data.private.json'), 'utf8')));
  assert.ok(Object.keys(d.tables).length >= 10);
  for (const [id, t] of Object.entries(d.tables)) assert.equal(M.coverage(t).ok, true, id);
  for (const t of Object.values(d.tables)) for (const r of t.rows) if (r.then) assert.ok(d.tables[r.then], r.then);
});
