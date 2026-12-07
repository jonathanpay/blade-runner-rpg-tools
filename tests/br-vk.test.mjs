import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import * as M from '../tools/br-vk/model.js';

test('Voight-Kampff: only a win identifies', () => {
  assert.equal(M.vkOutcome(2, 1).identified, true);
  assert.equal(M.vkOutcome(2, 1).margin, 1);
  const tie = M.vkOutcome(1, 1); assert.equal(tie.identified, false); assert.equal(tie.winner, 'tie'); assert.equal(tie.repeat, true);
  assert.equal(M.vkOutcome(0, 2).winner, 'subject');
  assert.equal(M.vkOutcome(0, 0).identified, false);
});
test('Baseline: the escalation track', () => {
  const pass = M.baselineOutcome(0, true);
  assert.deepEqual([pass.passed, pass.fails, pass.step, pass.reset], [true, 0, 'Pass', false]);
  assert.deepEqual(pass.effects, [{ type: 'promotion', amount: 1 }]);
  const f1 = M.baselineOutcome(0, false); assert.deepEqual([f1.fails, f1.step], [1, 'Warning']);
  assert.deepEqual(f1.effects, [{ type: 'humanity', amount: 1 }]);
  const f2 = M.baselineOutcome(1, false); assert.deepEqual([f2.fails, f2.step], [2, 'Recalibration']);
  assert.ok(f2.effects.some(e => e.type === 'recalibration' && e.maxResolve === -1 && e.healStress));
  const f3 = M.baselineOutcome(2, false); assert.deepEqual([f3.fails, f3.step], [3, 'Flagged']);
  assert.equal(M.baselineOutcome(3, false).fails, 3);
  const reset = M.baselineOutcome(2, true); assert.equal(reset.fails, 0); assert.equal(reset.reset, true);
  assert.equal(M.baselineOutcome(-5, false).fails, 1);
});
test('Baseline due at zero Promotion Points', () => {
  assert.equal(M.baselineDue('0'), true); assert.equal(M.baselineDue(0), true);
  assert.equal(M.baselineDue('2'), false); assert.equal(M.baselineDue(''), false); assert.equal(M.baselineDue(null), false);
});
test('records resolve by mode', () => {
  const v = M.newTest('vk'); v.testerSuccesses = 2; v.subjectSuccesses = 1; assert.equal(M.resolve(v).label, 'Identified');
  v.subjectSuccesses = 2; assert.equal(M.resolve(v).label, 'Inconclusive (tie)');
  const b = M.newTest('baseline'); assert.equal(M.resolve(b), null);
  b.passed = false; b.failsBefore = 1; assert.equal(M.resolve(b).label, 'Recalibration');
  assert.match(M.describeEffects(M.resolve(b).effects), /Humanity/);
});
test('a Nexus-9 VK draws an advisory, a Baseline does not', () => {
  const v = M.newTest('vk'); v.subject.nexus9 = true; assert.equal(M.advisories(v).length, 1);
  const b = M.newTest('baseline'); b.subject.nexus9 = true; assert.equal(M.advisories(b).length, 0);
});
test('sanitise clamps values and rejects junk', () => {
  const t = M.sanitiseTest({ mode: 'weird', testerSuccesses: 999, failsBefore: 9, passed: 'yes', subject: { name: 'X', ref: { kind: 'npc', id: 'a' } }, questions: [{ q: 'q', note: 'n' }, null] });
  assert.equal(t.mode, 'vk'); assert.equal(t.testerSuccesses, 40); assert.equal(t.failsBefore, 3); assert.equal(t.passed, null);
  assert.equal(t.subject.ref.id, 'a'); assert.equal(t.questions.length, 2);
  assert.throws(() => M.sanitiseTest(null));
  assert.throws(() => M.validateArchive({ format: 'x', tests: [] }));
  assert.equal(M.validateArchive({ format: M.FORMAT, tests: [t] }).length, 1);
});
test('entity data is flat', () => {
  const b = M.newTest('baseline'); b.subject.name = 'Ash'; b.passed = false; b.failsBefore = 0;
  const d = M.entityData(b);
  assert.equal(d.outcome, 'Warning'); assert.equal(d.failsAfter, 1);
  for (const v of Object.values(d)) assert.ok(['string', 'number'].includes(typeof v));
});
test('data file validator', () => {
  const d = M.validateData({ format: M.DATA_FORMAT, name: 'S', questions: ['a', '', { n: 'b' }, 4], outcomes: { pass: 'p', bogus: 'x' } });
  assert.deepEqual(d.questions, ['a', 'b']); assert.deepEqual(d.outcomes, { pass: 'p' });
  assert.equal(M.outcomeText(d, 'pass'), 'p'); assert.equal(M.outcomeText(null, 'pass'), '');
  assert.throws(() => M.validateData({ format: 'other' }));
});
test('the real private pack validates when present', { skip: !process.env.BR_DATA || !existsSync(path.join(process.env.BR_DATA || '', 'br-vk-data.private.json')) }, () => {
  const d = M.validateData(JSON.parse(readFileSync(path.join(process.env.BR_DATA, 'br-vk-data.private.json'), 'utf8')));
  assert.ok(Object.keys(d.outcomes).length >= 4);
});
