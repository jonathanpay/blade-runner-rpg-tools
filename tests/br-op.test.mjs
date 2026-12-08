import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../tools/br-op/model.js';

/* rng(sides, ...rolls): a random source that yields the given rolls on a die with that many sides. raw(...f): fixed fractions. */
const raw = (...f) => () => f.shift();
const rng = (sides, ...rolls) => { const q = [...rolls]; return () => (q.shift() - 1) / sides + 1e-9; };

test('theme: 1 to 4 pick one theme in order', () => {
  M.THEME_IDS.forEach((id, i) => assert.deepEqual(M.rollTheme(rng(6, i + 1)).themes, [id]));
});
test('theme: 5 or 6 roll twice and combine two different themes, rerolling 5 and 6', () => {
  const t = M.rollTheme(rng(6, 5, 6, 2, 2, 3));
  assert.equal(t.roll, 5); assert.deepEqual(t.themes, ['inside', 'moral']);
});
test('hook is a D8 on the theme table', () => {
  assert.deepEqual(M.rollHook('moral', rng(8, 8)), { theme: 'moral', roll: 8 });
  assert.equal(M.hookTable('moral'), 'rebellion.hook.moral');
});
test('activation bands: 1-2 early, 3-6 standard, 7-9 pressure, 10 emergency', () => {
  const band = r => M.activationBand(r);
  assert.deepEqual([1, 2].map(band), ['early', 'early']);
  assert.deepEqual([3, 4, 5, 6].map(band), Array(4).fill('standard'));
  assert.deepEqual([7, 8, 9].map(band), Array(3).fill('pressure'));
  assert.equal(band(10), 'emergency');
});
test('buildOp rolls theme, one hook per theme and activation', () => {
  const op = M.newOp();
  M.buildOp(op, {}, raw(0.7, 0, 0.2, 0.5, 0.99, 0.95));   // D6 5, then themes 1 and 2; D8 5 and 8; D10 10
  assert.equal(op.themeRoll, 5); assert.deepEqual(op.themes, ['cause', 'inside']);
  assert.deepEqual(op.hooks.map(h => [h.theme, h.roll]), [['cause', 5], ['inside', 8]]);
  assert.deepEqual(op.activation, { roll: 10, band: 'emergency' });
});
test('buildOp keeps a locked theme', () => {
  const op = M.newOp(); op.themes = ['cause']; op.themeRoll = 1;
  M.buildOp(op, { theme: false, hooks: true, activation: false }, () => 0.5);
  assert.deepEqual(op.themes, ['cause']); assert.equal(op.hooks.length, 1); assert.equal(op.activation, null);
});
test('a rerolled hook replaces only that theme', () => {
  const op = M.newOp(); op.themes = ['cause', 'moral'];
  op.hooks = [{ theme: 'cause', roll: 1, text: 'a' }, { theme: 'moral', roll: 2, text: 'b' }];
  M.rerollHook(op, 'moral', rng(8, 7));
  assert.equal(op.hooks[0].text, 'a'); assert.equal(op.hooks[1].roll, 7); assert.equal(M.rerollHook(op, 'inside', () => 0), null);
});
test('Operation Event 6 raises Heat by one, other rolls do not; Heat caps at 6', () => {
  const op = M.newOp();
  assert.equal(M.operationEvent(op, null, 3).heat, false); assert.equal(op.heat, 1);
  M.operationEvent(op, null, 6); assert.equal(op.heat, 2);
  for (let i = 0; i < 9; i++) M.operationEvent(op, null, 6); assert.equal(op.heat, 6);
});
test('Cover Event 6 asks for a one-step drop', () => {
  const op = M.newOp();
  assert.equal(M.coverEvent(op, null, 6).degrade, true); assert.equal(M.coverEvent(op, null, 5).degrade, false);
});
test('cover steps along the ladder and stops at both ends', () => {
  assert.equal(M.coverStep('Secure', 1), 'Marked'); assert.equal(M.coverStep('Secure', -1), 'Secure');
  assert.equal(M.coverStep('Redacted', 1), 'Redacted'); assert.equal(M.coverStep('Compromised', -1), 'Flagged');
  assert.equal(M.coverStep('nonsense', 1), 'Marked');
});
test('Shifts: Heat falls one a Shift, a new day is reported every fourth Shift, Downtime after three', () => {
  const op = M.newOp(); M.raiseHeat(op, 3); assert.equal(op.heat, 4);
  const days = []; for (let i = 0; i < 8; i++) days.push(M.nextShift(op));
  assert.deepEqual(days, [false, false, false, true, false, false, false, true]);
  assert.equal(op.heat, 1); assert.ok(M.downtimeDue(op));
  M.takeDowntime(op); assert.equal(M.downtimeDue(op), false);
});
test('crew: no duplicates, capped', () => {
  const op = M.newOp();
  assert.ok(M.addCrew(op, { kind: 'character', id: 'a' }, 'Ana')); assert.equal(M.addCrew(op, { kind: 'character', id: 'a' }, 'Ana'), null);
  for (let i = 0; i < 20; i++) M.addCrew(op, { kind: 'character', id: 'x' + i }, 'n');
  assert.equal(op.crew.length, M.MAX_CREW);
});
test('sanitise keeps a Rebellion operation and drops bad input', () => {
  const op = M.sanitiseOp({ name: 'N', ruleset: 'core', themes: ['cause', 'bogus', 'cause', 'moral', 'inside'], hooks: [{ theme: 'cause', roll: 9 }, { theme: 'moral', roll: 3, text: 'x' }],
    activation: { roll: 8 }, crew: [{ kind: 'character', id: '__proto__ bad' }, { kind: 'character', id: 'ok', name: 'Ok' }], heat: 99, themeRoll: 7, cards: [{ id: 'c' }] });
  assert.equal(op.ruleset, 'rebellion'); assert.deepEqual(op.themes, ['cause', 'moral']);
  assert.equal(op.hooks.length, 1); assert.equal(op.activation.band, 'pressure'); assert.equal(op.heat, 6);
  assert.equal(op.crew.length, 1); assert.equal(op.themeRoll, null); assert.deepEqual(op.cards, []);
});
test('archive round trip, and rejection of a wrong file', () => {
  const op = M.newOp(); op.name = 'Round'; M.buildOp(op, {}, () => 0.1);
  const back = M.validateArchive(JSON.parse(JSON.stringify({ format: M.FORMAT, ops: [op] })))[0];
  assert.equal(back.name, 'Round'); assert.deepEqual(back.themes, op.themes); assert.equal(back.activation.roll, op.activation.roll);
  assert.throws(() => M.validateArchive({ format: 'nope', ops: [op] })); assert.throws(() => M.validateArchive({ format: M.FORMAT, ops: [] }));
  const evil = JSON.parse('{"format":"br-op-backup/1","ops":[{"__proto__":{"polluted":1},"name":"x","crew":[{"kind":"__proto__","id":"a"}]}]}');
  M.validateArchive(evil); assert.equal({}.polluted, undefined);
});
test('summary and campaign data carry no more than the numbers and the typed text', () => {
  const op = M.newOp(); op.name = 'Night'; op.themes = ['cause']; op.activation = { roll: 10, band: 'emergency' }; op.hooks = [{ theme: 'cause', roll: 4, text: 'my hook' }];
  const s = M.summary(op); assert.match(s, /Activation 10/); assert.match(s, /my hook/);
  const d = M.entityData(op); assert.equal(d.ruleset, 'rebellion'); assert.equal(d.heat, 1); assert.ok(d.summary.length <= 500);
});
test('words come from the data file only, and are copied into empty hooks', () => {
  const d = { tables: { 'rebellion.hook.cause': { title: 'T1', rows: [{ lo: 1, hi: 4, n: 'low' }, { lo: 5, hi: 8, n: 'high' }] } } };
  assert.equal(M.rowText(d, 'rebellion.hook.cause', 6), 'high'); assert.equal(M.rowText(null, 'x', 1), ''); assert.equal(M.rowText(d, 'rebellion.hook.cause', 99), '');
  assert.equal(M.themeLabel(d, 'cause'), 'T1'); assert.equal(M.themeLabel({ tables: { 'rebellion.hook.moral': { title: 'Operation hook: Moral' } } }, 'moral'), 'Moral'); assert.equal(M.themeLabel(null, 'moral'), 'Theme 3');
  const op = M.newOp(); op.hooks = [{ theme: 'cause', roll: 2, text: '' }, { theme: 'cause', roll: 7, text: 'mine' }];
  M.fillHookText(op, d); assert.deepEqual(op.hooks.map(h => h.text), ['low', 'mine']);
});
