import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

/* br-dice.js is a plain browser script. Load the real file with a window to hang
 * itself on. Rules: _notes/br-tools-prd.md 8.1 and 8.2. */
const source = readFileSync(new URL('../tools/br-dice.js', import.meta.url), 'utf8');
globalThis.window = {};
new Function(source)();
const D = globalThis.window.BrDice;

/* rollDie(sides) is 1 + floor(r * sides). rig(sides, faces) hands back, call by call,
 * the r that produces exactly the face asked for on a die of that many sides. */
const rig = (sides, faces) => {
  let i = 0;
  return () => { const k = i++; return (faces[k] - 0.5) / sides[k]; };
};
const rigAll = (n, faces) => rig(faces.map(() => n), faces);

test('ratings map to dice: A D12, B D10, C D8, D D6', () => {
  assert.deepEqual(D.LEVELS, ['A', 'B', 'C', 'D']);
  assert.equal(D.dieSize('A'), 12);
  assert.equal(D.dieSize('b'), 10);
  assert.equal(D.dieSize('C'), 8);
  assert.equal(D.dieSize('D'), 6);
  assert.throws(() => D.dieSize('E'), /Unknown rating/);
});

test('6 is a success, 10 and above are two, 5 and below are none', () => {
  assert.deepEqual([1, 5, 6, 9, 10, 12].map(D.successesOf), [0, 0, 1, 1, 2, 2]);
});

test('a D3 is a D6 halved and rounded up', () => {
  const faces = [];
  const rng = () => { const f = faces.shift(); return (f - 1 + 0.5) / 6; };
  const out = [1, 2, 3, 4, 5, 6].map(f => { faces.push(f); return D.rollD3(rng); });
  assert.deepEqual(out, [1, 1, 2, 2, 3, 3]);
});

test('two Base Dice: the attribute die and the skill die', () => {
  assert.deepEqual(D.buildPool({attribute: 'B', skill: 'C'}), {dice: [10, 8], modifier: 0});
});

test('advantage adds a die the same type as the lower; disadvantage removes the lower', () => {
  assert.deepEqual(D.buildPool({attribute: 'B', skill: 'C', advantage: 1}).dice, [10, 8, 8]);
  assert.deepEqual(D.buildPool({attribute: 'C', skill: 'A', advantage: 1}).dice, [8, 12, 8]);
  assert.deepEqual(D.buildPool({attribute: 'B', skill: 'C', disadvantage: 1}).dice, [10]);
  assert.deepEqual(D.buildPool({attribute: 'D', skill: 'D', disadvantage: 1}).dice, [6]);
});

test('advantages and disadvantages cancel one for one, then at most one counts', () => {
  assert.equal(D.buildPool({attribute: 'B', skill: 'C', advantage: 1, disadvantage: 1}).modifier, 0);
  assert.deepEqual(D.buildPool({attribute: 'B', skill: 'C', advantage: 3}).dice, [10, 8, 8]);
  assert.deepEqual(D.buildPool({attribute: 'B', skill: 'C', advantage: 3, disadvantage: 1}).dice, [10, 8, 8]);
  assert.deepEqual(D.buildPool({attribute: 'B', skill: 'C', disadvantage: 3, advantage: 1}).dice, [10]);
  assert.deepEqual(D.buildPool({attribute: 'B', skill: 'C', disadvantage: 2}).dice, [10]);
});

test('help is an advantage whose extra die is the helper\'s skill die', () => {
  assert.deepEqual(D.buildPool({attribute: 'B', skill: 'C', help: 'A'}).dice, [10, 8, 12]);
  // A disadvantage cancels the help, leaving the plain pool.
  assert.deepEqual(D.buildPool({attribute: 'B', skill: 'C', help: 'A', disadvantage: 1}).dice, [10, 8]);
});

test('a roll succeeds on one success and is critical on two', () => {
  const r = D.rollPool([8, 8], rigAll(8, [6, 3]));
  assert.equal(r.successes, 1);
  assert.ok(r.success && !r.critical);
  const c = D.rollPool([12, 8], rig([12, 8], [10, 3]));
  assert.equal(c.successes, 2); // one D12 showing 10 is two successes
  assert.ok(c.critical);
  const f = D.rollPool([8, 8], rigAll(8, [5, 1]));
  assert.ok(!f.success);
  assert.equal(f.ones, 1);
});

test('an unrated skill is D: attribute and skill dice come from the level', () => {
  const r = D.roll({attribute: 'C', skill: 'D'}, D.seeded(1));
  assert.deepEqual(r.dice.map(d => d.sides), [8, 6]);
});

test('seeded rolls repeat, and stay inside the die', () => {
  const a = D.seeded(42), b = D.seeded(42);
  for (let i = 0; i < 200; i++) {
    const x = D.rollDie(12, a), y = D.rollDie(12, b);
    assert.equal(x, y);
    assert.ok(x >= 1 && x <= 12);
  }
});

test('pushing re-rolls every die not showing a 1, and all dice count after', () => {
  // D8 shows 3 and D8 shows 1. Push: the 3 is re-rolled to a 7, the 1 stays.
  const start = D.rollPool([8, 8], rigAll(8, [3, 1]));
  const p = D.push(start, {attribute: 'strength'}, rigAll(8, [7]));
  assert.ok(p.ok);
  assert.deepEqual(p.result.dice.map(d => d.face), [7, 1]);
  assert.equal(p.result.successes, 1);
  assert.equal(p.result.pushes, 1);
});

test('a die already showing a success is re-rolled too, and can end worse', () => {
  const start = D.rollPool([10, 8], rig([10, 8], [6, 2]));
  const p = D.push(start, {attribute: 'strength'}, rig([10, 8], [4, 4]));
  assert.deepEqual(p.result.dice.map(d => d.face), [4, 4]);
  assert.equal(p.result.successes, 0);
});

test('a push costs one point per 1 showing, including 1s from the first roll', () => {
  const start = D.rollPool([8, 8], rigAll(8, [1, 4]));
  const p = D.push(start, {attribute: 'strength'}, rigAll(8, [1]));
  assert.equal(p.result.ones, 2);
  assert.deepEqual(p.cost, {type: 'damage', amount: 2});
});

test('damage for Strength and Agility, stress for Intelligence and Empathy', () => {
  const mk = () => D.rollPool([8, 8], rigAll(8, [1, 2]));
  const t = a => D.push(mk(), {attribute: a}, rigAll(8, [3])).cost.type;
  assert.equal(t('strength'), 'damage');
  assert.equal(t('agility'), 'damage');
  assert.equal(t('intelligence'), 'stress');
  assert.equal(t('empathy'), 'stress');
  assert.equal(t('maneuverability'), 'unspecified');
});

test('a Replicant always takes stress, even on Strength or Agility', () => {
  const start = D.rollPool([8, 8], rigAll(8, [1, 2]));
  const p = D.push(start, {attribute: 'strength', replicant: true}, rigAll(8, [3]));
  assert.equal(p.cost.type, 'stress');
});

test('humans push once; Replicants push twice', () => {
  const human = D.rollPool([8, 8], rigAll(8, [2, 3]));
  const h1 = D.push(human, {attribute: 'agility'}, rigAll(8, [2, 3]));
  assert.ok(h1.ok);
  const h2 = D.push(h1.result, {attribute: 'agility'}, rigAll(8, [2, 3]));
  assert.deepEqual(h2, {ok: false, reason: 'limit'});

  const rep = D.rollPool([8, 8], rigAll(8, [2, 3]));
  const r1 = D.push(rep, {attribute: 'agility', replicant: true}, rigAll(8, [2, 3]));
  const r2 = D.push(r1.result, {attribute: 'agility', replicant: true}, rigAll(8, [2, 3]));
  assert.ok(r1.ok && r2.ok);
  assert.equal(r2.result.pushes, 2);
  assert.equal(r2.result.costs.length, 2);
  assert.deepEqual(D.push(r2.result, {attribute: 'agility', replicant: true}, rigAll(8, [2, 3])), {ok: false, reason: 'limit'});
});

test('a passive roll cannot be pushed', () => {
  const r = D.rollPool([8, 8], rigAll(8, [2, 3]));
  assert.deepEqual(D.push(r, {attribute: 'intelligence', passive: true}), {ok: false, reason: 'passive'});
});

test('push does not change the roll it was given', () => {
  const start = D.rollPool([8, 8], rigAll(8, [2, 3]));
  const before = JSON.stringify(start);
  D.push(start, {attribute: 'strength'}, rigAll(8, [6, 6]));
  assert.equal(JSON.stringify(start), before);
});

test('opposed: each opposing success cancels one; ties go to neither', () => {
  const r = n => ({successes: n});
  assert.deepEqual(D.opposed(r(3), r(1)), {net: 2, winner: 'active'});
  assert.deepEqual(D.opposed(r(1), r(1)), {net: 0, winner: 'tie'});
  assert.deepEqual(D.opposed(r(1), r(2)), {net: 0, winner: 'opponent'});
});

test('chance of success matches the exact figures', () => {
  const pct = sizes => Math.round(D.chanceOfSuccess(sizes) * 100);
  assert.equal(pct([6]), 17);
  assert.equal(pct([12]), 58);
  assert.equal(pct([6, 6]), 31);
  assert.equal(pct([8, 8]), 61);
  assert.equal(pct([10, 10]), 75);
  assert.equal(pct([6, 12]), 65);
});

test('over many seeded rolls, the success rate agrees with the exact chance', () => {
  const rng = D.seeded(7);
  let hits = 0;
  const n = 20000;
  for (let i = 0; i < n; i++) if (D.roll({attribute: 'C', skill: 'C'}, rng).success) hits++;
  const expected = D.chanceOfSuccess([8, 8]);
  assert.ok(Math.abs(hits / n - expected) < 0.015, `${hits / n} vs ${expected}`);
});
