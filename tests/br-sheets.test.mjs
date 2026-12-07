import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import * as M from '../tools/br-sheets/model.js';

const here = path.dirname(fileURLToPath(import.meta.url));
globalThis.window = {};
new Function(readFileSync(path.join(here, '../tools/br-dice.js'), 'utf8'))();
const Dice = globalThis.window.BrDice;
const sample = JSON.parse(readFileSync(path.join(here, 'fixtures/br-sheets-tables.sample.json'), 'utf8'));
if (!globalThis.crypto) globalThis.crypto = { randomUUID: () => Math.random().toString(36).slice(2) };
const seq = (...xs) => { let i = 0; return () => xs[i++ % xs.length]; };

test('level dice match the dice module', () => assert.deepEqual(M.LEVEL_DIE, Dice.DIE));

test('Health and Resolve, core', () => {
  const h = { ruleset: 'core', origin: 'human', strength: 'B', agility: 'C', intelligence: 'C', empathy: 'D' };
  assert.deepEqual(M.derived(h), { health: 5, resolve: 4 }); // ceil(18/4), ceil(14/4)
  assert.deepEqual(M.derived({ ...h, origin: 'replicant' }), { health: 7, resolve: 2 });
  assert.deepEqual(M.derived({ strength: 'A' }), { health: null, resolve: null });
});
test('Health and Resolve, Rebellion origins', () => {
  const v = { ruleset: 'rebellion', strength: 'C', agility: 'C', intelligence: 'C', empathy: 'C' };
  assert.deepEqual(M.derived({ ...v, origin: 'human' }), { health: 4, resolve: 4 });
  assert.deepEqual(M.derived({ ...v, origin: 'n8' }), { health: 5, resolve: 3 });
  assert.deepEqual(M.derived({ ...v, origin: 'n9' }), { health: 6, resolve: 2 });
});
test('NPC Replicant adds 2 Health only', () => {
  const v = { strength: 'C', agility: 'C', intelligence: 'C', empathy: 'C', replicant: true };
  assert.deepEqual(M.derived(v, { npc: true }), { health: 6, resolve: 4 });
});
test('broken flags', () => {
  const v = { strength: 'D', agility: 'D', intelligence: 'D', empathy: 'D', damageTaken: '3', stressTaken: '2' };
  const c = M.condition(v);
  assert.equal(c.health, 3); assert.equal(c.brokenBody, true); assert.equal(c.brokenMind, false);
});

test('starting budgets', () => {
  assert.deepEqual(M.startingBudget({ origin: 'human', yearsBand: 'seasoned' }), { attributes: 3, skills: 10, specialties: 1, promotionDie: 'D6', chinyen: 0, replicant: false });
  const rep = M.startingBudget({ origin: 'replicant', yearsBand: 'oldtimer' });
  assert.equal(rep.attributes, 5); assert.equal(rep.skills, 8); assert.equal(rep.replicant, true);
  assert.equal(M.startingBudget({ origin: 'human' }), null);
  assert.deepEqual(M.startingBudget({ ruleset: 'rebellion', origin: 'n9' }), { attributes: 5, skills: 8, specialties: 0, chinyen: -1, replicant: true });
  assert.equal(M.startingBudget({ ruleset: 'rebellion', origin: 'human' }).replicant, false);
});
test('band and origin from dice', () => {
  assert.deepEqual([1, 2, 3, 6, 7, 10, 11, 12].map(M.bandForRoll), ['rookie', 'rookie', 'seasoned', 'seasoned', 'veteran', 'veteran', 'oldtimer', 'oldtimer']);
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(M.originForRoll), ['human', 'human', 'n8', 'n8', 'n9', 'n9']);
});
test('build advice warns, never throws', () => {
  const v = { ruleset: 'core', origin: 'human', yearsBand: 'rookie', strength: 'A', agility: 'A', intelligence: 'A' };
  assert.ok(M.validateBuild(v).some(w => /Attributes: 6 increases used, 4 allowed/.test(w)));
  assert.ok(M.validateBuild({}).length === 1);
  const rep = { ruleset: 'core', origin: 'replicant', intelligence: 'B', strength: 'C', agility: 'C', empathy: 'C' };
  assert.ok(M.validateBuild(rep).some(w => /Strength or Agility/.test(w)));
  const key = M.validateBuild({ ruleset: 'core', origin: 'human', yearsBand: 'rookie', strength: 'C' }, { archetype: { keyAttribute: 'Strength', keySkills: ['Force'] } });
  assert.ok(key.some(w => /key attribute/.test(w)));
});
test('skill costs', () => { assert.deepEqual(['D', 'C', 'B', 'A'].map(M.skillCost), [5, 10, 15, null]); });
test('rolls with a fixed rng', () => {
  assert.equal(M.rollBand(seq(0.99)), 'oldtimer');
  assert.equal(M.rollOrigin(seq(0)), 'human');
  assert.equal(M.rollPromotion({ origin: 'replicant' }, seq(0)), 0); // D3 roll 1, minus 1
  assert.equal(M.rollChinyen({ ruleset: 'core', origin: 'human', yearsBand: 'rookie', chinyenDie: 'D6' }, seq(0)), 0); // 1 + (-1)
  assert.equal(M.rollChinyen({ origin: 'human', yearsBand: 'rookie' }), null);
});

test('archive round trip and rejection', () => {
  const s = M.newSheet('character'); s.values.name = 'Ash';
  const back = M.validateArchive({ format: M.FORMAT, sheets: [s] });
  assert.equal(back[0].values.name, 'Ash');
  assert.throws(() => M.validateArchive({ format: 'x', sheets: [s] }));
  assert.throws(() => M.validateArchive({ format: M.FORMAT, sheets: [{ ...s, values: JSON.parse('{"__proto__":"x"}') }] }));
  assert.throws(() => M.validateArchive({ format: M.FORMAT, sheets: [{ ...s, type: 'ship' }] }));
});

test('tables validator and lookups', () => {
  const t = M.validateTables(sample);
  assert.equal(t.archetypes.core.length, 1); assert.equal(t.archetypes.rebellion[0].coverTypes[0], 'Sample cover');
  assert.deepEqual(M.archetypeNames(t, 'core'), ['Sample Alpha']);
  assert.equal(M.archetypeInfo(t, 'core', ' sample alpha ').chinyenDie, 'D6');
  assert.equal(M.archetypeTableId({ ruleset: 'rebellion', origin: 'n8' }), 'archetype.rebellion.replicant');
  assert.equal(M.rollOn(t, 'archetype.core.human', seq(0.99)).row.n, 'Sample Beta');
  assert.equal(M.rollOn(t, 'nope'), null);
  assert.throws(() => M.validateTables({ format: 'other' }));
});

test('the real private pack validates when present', { skip: !process.env.BR_DATA }, () => {
  const f = path.join(process.env.BR_DATA, 'br-sheets-tables.private.json');
  assert.ok(existsSync(f));
  const t = M.validateTables(JSON.parse(readFileSync(f, 'utf8')));
  assert.equal(t.archetypes.core.length, 7); assert.equal(t.archetypes.rebellion.length, 6);
  assert.ok(t.rolls['archetype.core.human']);
});
