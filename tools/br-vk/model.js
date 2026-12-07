/* model.js — Voight-Kampff and Baseline tests: outcomes, the escalation track, records, validation.
 * No DOM, no dice, no network: the page rolls with br-dice.js and hands the successes in.
 * Rules: _notes/br-tools-prd.md section 8.7 (and 8.4 for Humanity, 8.3 for stress).
 */
export const FORMAT = 'br-vk-backup/1';
export const DATA_FORMAT = 'br-vk-data/1';
export const MODES = { vk: 'Voight-Kampff', baseline: 'Baseline' };
export const BASELINE_STEPS = ['Pass', 'Warning', 'Recalibration', 'Flagged'];
export const MAX_FAILS = 3;
const MAX_TEXT = 2000, MAX_TESTS = 300;
const T = (x, n = MAX_TEXT) => (typeof x === 'string' ? x.slice(0, n) : '');

/* Voight-Kampff: the tester rolls Insight, the subject rolls Manipulation with disadvantage.
 * Only a win identifies the subject; a tie or a loss is inconclusive and the test is repeated. */
export function vkOutcome(testerSuccesses, subjectSuccesses) {
  const a = Math.max(0, testerSuccesses | 0), b = Math.max(0, subjectSuccesses | 0);
  const winner = a > b ? 'tester' : a < b ? 'subject' : 'tie';
  return { winner, key: winner === 'tester' ? 'identified' : 'inconclusive', identified: winner === 'tester', repeat: winner !== 'tester', margin: Math.max(0, a - b) };
}

/* Baseline: one Insight roll, no opposition. failsBefore is the track going in (0 to 3).
 * A pass resets the track and earns a Replicant a Promotion Point. A failure moves it up one
 * step and earns a Humanity Point; the second failure is Recalibration (all stress healed, maximum
 * Resolve down by one), the third flags the subject for retirement. */
export function baselineOutcome(failsBefore, passed) {
  const before = Math.min(MAX_FAILS, Math.max(0, failsBefore | 0));
  if (passed) return { passed: true, fails: 0, step: 'Pass', key: 'pass', effects: [{ type: 'promotion', amount: 1 }], reset: before > 0 };
  const fails = Math.min(MAX_FAILS, before + 1);
  const effects = [{ type: 'humanity', amount: 1 }];
  if (fails === 2) effects.push({ type: 'recalibration', maxResolve: -1, healStress: true });
  return { passed: false, fails, step: BASELINE_STEPS[fails], key: ['pass', 'warning', 'recalibration', 'flagged'][fails], effects, reset: false };
}
export function describeEffects(effects) {
  return effects.map(e => e.type === 'promotion' ? `+${e.amount} Promotion Point` : e.type === 'humanity' ? `+${e.amount} Humanity Point` : 'Recalibration: all stress healed, maximum Resolve −1').join('; ');
}
/* Replicants at zero Promotion Points must take a Baseline in the next Shift; so must anyone the Case File names. */
export const baselineDue = promotion => promotion !== '' && promotion != null && Number(promotion) === 0;

/* ---------- records ---------- */
export function newTest(mode = 'vk') {
  return { id: crypto.randomUUID().slice(0, 12), mode: mode === 'baseline' ? 'baseline' : 'vk', date: new Date().toISOString(), subject: { name: '', ref: null, nexus9: false }, tester: { name: '', ref: null }, caseName: '', testerSuccesses: 0, subjectSuccesses: 0, passed: null, failsBefore: 0, outcome: '', notes: '', questions: [] };
}
export function resolve(t) {
  if (t.mode === 'baseline') {
    if (t.passed == null) return null;
    const o = baselineOutcome(t.failsBefore, t.passed); return { ...o, label: o.step };
  }
  const o = vkOutcome(t.testerSuccesses, t.subjectSuccesses);
  return { ...o, label: o.identified ? 'Identified' : o.winner === 'tie' ? 'Inconclusive (tie)' : 'Inconclusive' };
}
export const advisories = t => (t.mode === 'vk' && t.subject.nexus9 ? ['The core text says Nexus-9 Replicants are built to pass a Voight-Kampff test. Use a Baseline Test instead.'] : []);

export function sanitiseTest(x) {
  if (!x || typeof x !== 'object' || Array.isArray(x)) throw Error('Invalid test.');
  const t = newTest(x.mode);
  if (typeof x.id === 'string' && /^[\w-]{1,60}$/.test(x.id)) t.id = x.id;
  t.date = T(x.date, 40) || t.date;
  const who = o => ({ name: T(o && o.name, 200), ref: o && o.ref && typeof o.ref.kind === 'string' && typeof o.ref.id === 'string' ? { kind: o.ref.kind.slice(0, 20), id: o.ref.id.slice(0, 80) } : null });
  t.subject = { ...who(x.subject), nexus9: !!(x.subject && x.subject.nexus9) }; t.tester = who(x.tester);
  t.caseName = T(x.caseName, 200); t.notes = T(x.notes);
  const n = (v, hi) => (Number.isFinite(v) ? Math.min(hi, Math.max(0, Math.trunc(v))) : 0);
  t.testerSuccesses = n(x.testerSuccesses, 40); t.subjectSuccesses = n(x.subjectSuccesses, 40); t.failsBefore = n(x.failsBefore, MAX_FAILS);
  t.passed = typeof x.passed === 'boolean' ? x.passed : null;
  t.questions = (Array.isArray(x.questions) ? x.questions : []).slice(0, 40).map(q => ({ q: T(q && q.q, 400), note: T(q && q.note, 600) }));
  const r = resolve(t); t.outcome = r ? r.label : '';
  return t;
}
export function validateArchive(x) {
  if (!x || x.format !== FORMAT || !Array.isArray(x.tests) || x.tests.length > MAX_TESTS) throw Error('Choose a Voight-Kampff backup or exported test.');
  return x.tests.map(sanitiseTest);
}
/* The flat shape the campaign store keeps. */
export function entityData(t) {
  const r = resolve(t);
  return { mode: t.mode, subject: t.subject.name, tester: t.tester.name, caseName: t.caseName, outcome: r ? r.label : '', testerSuccesses: t.testerSuccesses, subjectSuccesses: t.subjectSuccesses, failsAfter: r && t.mode === 'baseline' ? r.fails : '', date: t.date, notes: t.notes.slice(0, 1000) };
}

/* ---------- the data file (br-vk-data/1): your own question list and outcome wording ---------- */
const S = (x, n = 600) => (typeof x === 'string' ? x.slice(0, n) : '');
const OUTCOME_KEYS = ['identified', 'inconclusive', 'pass', 'warning', 'recalibration', 'flagged'];
export function validateData(x) {
  if (!x || typeof x !== 'object' || Array.isArray(x) || x.format !== DATA_FORMAT) throw Error('Choose a Voight-Kampff data file (format br-vk-data/1).');
  const outcomes = {};
  if (x.outcomes && typeof x.outcomes === 'object' && !Array.isArray(x.outcomes)) for (const k of OUTCOME_KEYS) if (typeof x.outcomes[k] === 'string') outcomes[k] = S(x.outcomes[k]);
  const questions = (Array.isArray(x.questions) ? x.questions : []).slice(0, 200).map(q => (typeof q === 'string' ? q : q && q.n)).filter(q => typeof q === 'string' && q.trim()).map(q => q.slice(0, 400));
  return { format: DATA_FORMAT, name: S(x.name, 120) || 'Imported data', questions, outcomes };
}
export const outcomeText = (d, key) => (d && d.outcomes[key]) || '';
