import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as M from '../tools/br-case/model.js';

const here = path.dirname(fileURLToPath(import.meta.url));

test('shift clock: four Shifts a day, Downtime after three', () => {
  const c = M.newCase();
  for (let i = 0; i < 5; i++) M.advanceShift(c);
  assert.equal(M.dayOf(c), 2); assert.equal(M.shiftOfDay(c), 2);
  assert.equal(c.investigationShifts, 5); assert.ok(M.downtimeDue(c));
  M.takeDowntime(c); assert.equal(c.investigationShifts, 0);
  M.advanceShift(c, { investigation: false }); assert.equal(c.investigationShifts, 0);
});
test('deadline', () => {
  const c = M.newCase(); c.deadline = 3;
  assert.equal(M.shiftsLeft(c), 3); assert.equal(M.overdue(c), false);
  for (let i = 0; i < 3; i++) M.advanceShift(c);
  assert.equal(M.shiftsLeft(c), 0); assert.ok(M.overdue(c));
  assert.equal(M.shiftsLeft(M.newCase()), null);
});
test('Heat is Rebellion only, falls one a Shift, stays 1 to 6', () => {
  const core = M.newCase('core'); core.heat = 4; M.advanceShift(core); assert.equal(core.heat, 4);
  const r = M.newCase('rebellion'); M.raiseHeat(r, 9); assert.equal(r.heat, 6);
  M.advanceShift(r); assert.equal(r.heat, 5);
  for (let i = 0; i < 10; i++) M.advanceShift(r); assert.equal(r.heat, 1);
  M.raiseHeat(r, -5); assert.equal(r.heat, 1);
});
test('Cover degrades one step and stops at the last', () => {
  const c = M.newCase('rebellion');
  for (let i = 0; i < 7; i++) M.degradeCover(c);
  assert.equal(c.coverStatus, 'Redacted');
  M.setCover(c, 'Bogus'); assert.equal(c.coverStatus, 'Redacted');
});
test('cards and links', () => {
  const c = M.newCase(), a = M.addCard(c, 'clue'), b = M.addCard(c, 'suspect');
  assert.ok(M.addLink(c, a.id, b.id, 'leads to'));
  assert.equal(M.addLink(c, b.id, a.id), false); // already linked either way
  assert.equal(M.addLink(c, a.id, a.id), false);
  assert.equal(M.addLink(c, a.id, 'nope'), false);
  assert.equal(M.loose(c).length, 0);
  M.removeCard(c, a.id); assert.equal(c.links.length, 0); assert.equal(c.cards.length, 1);
});
test('edge clips to card borders', () => {
  const e = M.edge({ x: 0, y: 0 }, { x: 400, y: 0 });
  assert.equal(e.x1, M.CARD_W); assert.equal(e.x2, 400);
});
test('sanitise drops bad ids, dangling links and prototype keys', () => {
  const dirty = { name: 'X', cards: [{ id: 'a', type: 'clue' }, { id: 'a', type: 'clue' }, { id: '../x' }, { id: 'b', type: 'weird', x: 1e9 }], links: [{ from: 'a', to: 'b' }, { from: 'a', to: 'zz' }], heat: 99, coverStatus: 'nope' };
  const c = M.sanitiseCase(dirty);
  assert.equal(c.cards.length, 2); assert.equal(c.cards[1].type, 'clue'); assert.equal(c.cards[1].x, 20000);
  assert.equal(c.links.length, 1); assert.equal(c.heat, 6); assert.equal(c.coverStatus, 'Secure');
  assert.throws(() => M.validateArchive({ format: 'x', cases: [{}] }));
  assert.equal(M.validateArchive({ format: M.FORMAT, cases: [c] })[0].cards.length, 2);
});
test('summary names the case, clock and links', () => {
  const c = M.newCase('rebellion'); c.name = 'Test'; const a = M.addCard(c, 'clue'), b = M.addCard(c, 'location');
  a.title = 'Clue A'; b.title = 'Place B'; M.addLink(c, a.id, b.id, 'seen at');
  const s = M.summary(c);
  assert.match(s, /CASE: Test/); assert.match(s, /Heat 1/); assert.match(s, /seen at → Place B/);
});
test('data file validator accepts the private pack layout', () => {
  const d = M.validateData({ format: M.DATA_FORMAT, name: 'S', heat: [{ level: 2, activity: 'a', effect: 'e' }, { level: 9, activity: 'x' }], heatIncrease: [{ increase: '+1', crimes: 'Sample' }, { increase: 'bad', crimes: 'x' }], coverStatus: [{ status: 'Secure', description: 'd' }] });
  assert.equal(d.heat.length, 1); assert.equal(d.heatIncrease.length, 1); assert.equal(d.heatIncrease[0].amount, 1); assert.equal(d.coverStatus[0].n, 'Secure');
  assert.equal(M.heatInfo(d, 2).effect, 'e'); assert.equal(M.heatInfo(null, 2), null);
  assert.throws(() => M.validateData({ format: 'other' }));
});
test('the real private pack validates when present', { skip: !process.env.BR_DATA }, () => {
  const f = path.join(process.env.BR_DATA, 'br-case-data.private.json');
  assert.ok(existsSync(f));
  const d = M.validateData(JSON.parse(readFileSync(f, 'utf8')));
  assert.equal(d.heat.length, 6); assert.equal(d.coverStatus.length, 5); assert.ok(d.heatIncrease.length >= 3);
});
