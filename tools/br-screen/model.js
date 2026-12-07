/* model.js — Table screen: generator tables, Chinyen ledger, Heat, roll log. No DOM, no network.
 * The page holds the machinery (dice, ranges, chaining, arithmetic). The words come from an imported
 * data file in format br-screen-data/1. PRD sections 8.1 to 8.3 for dice, 8.10 for Heat.
 */
export const FORMAT = 'br-screen-backup/1';
export const DATA_FORMAT = 'br-screen-data/1';
export const HEAT_MIN = 1, HEAT_MAX = 6;
const T = (x, n = 600) => (typeof x === 'string' ? x.slice(0, n) : '');
const die = (sides, rng) => 1 + Math.floor((rng || Math.random)() * sides);

/* ---------- generator tables ---------- */
const ID = /^[a-z][a-zA-Z0-9.-]{0,60}$/;
const BAD = ['__proto__', 'constructor', 'prototype'];
export function validateData(x) {
  if (!x || typeof x !== 'object' || Array.isArray(x) || x.format !== DATA_FORMAT) throw Error('Choose a Table screen data file (format br-screen-data/1).');
  const tables = {};
  if (x.tables && typeof x.tables === 'object' && !Array.isArray(x.tables)) {
    for (const [id, t] of Object.entries(x.tables).slice(0, 120)) {
      if (!ID.test(id) || BAD.includes(id) || !t || typeof t !== 'object') continue;
      const dice = /^D\d{1,3}$/.test(t.dice) ? t.dice : '';
      const rows = (Array.isArray(t.rows) ? t.rows : []).slice(0, 120).filter(r => r && Number.isInteger(r.lo) && Number.isInteger(r.hi) && r.hi >= r.lo && typeof r.n === 'string' && r.n)
        .map(r => ({ lo: r.lo, hi: r.hi, n: T(r.n, 800), then: typeof r.then === 'string' && ID.test(r.then) ? r.then : '', again: Number.isInteger(r.again) ? Math.min(3, Math.max(0, r.again)) : 0 }));
      if (dice && rows.length) tables[id] = { title: T(t.title, 120) || id, group: T(t.group, 60) || 'Other', dice, rows };
    }
  }
  const reference = (Array.isArray(x.reference) ? x.reference : []).slice(0, 60).filter(r => r && typeof r === 'object' && typeof r.text === 'string')
    .map(r => ({ title: T(r.title, 120), text: T(r.text, 2000) }));
  return { format: DATA_FORMAT, name: T(x.name, 120) || 'Imported data', tables, reference };
}
export const groups = d => { const g = {}; if (d) for (const [id, t] of Object.entries(d.tables)) (g[t.group] ||= []).push({ id, title: t.title }); return g; };
/* Rows must cover 1..sides without gaps or overlaps, or a roll can miss. Returned for the data-file status. */
export function coverage(t) {
  const sides = Number(t.dice.slice(1)), seen = new Array(sides + 1).fill(0);
  for (const r of t.rows) for (let i = Math.max(1, r.lo); i <= Math.min(sides, r.hi); i++) seen[i]++;
  const missing = [], doubled = [];
  for (let i = 1; i <= sides; i++) { if (!seen[i]) missing.push(i); if (seen[i] > 1) doubled.push(i); }
  return { missing, doubled, ok: !missing.length && !doubled.length };
}
/* Roll on a table; follow `then` into another table, and `again` rolls the same table more times. */
export function rollTable(d, id, rng, depth = 0) {
  const t = d && d.tables[id]; if (!t) return null;
  const roll = die(Number(t.dice.slice(1)), rng), row = t.rows.find(r => roll >= r.lo && roll <= r.hi) || null;
  const out = { id, title: t.title, dice: t.dice, roll, text: row ? row.n : '(no row for this roll)', parts: [] };
  if (row && depth < 3) {
    if (row.then) { const sub = rollTable(d, row.then, rng, depth + 1); if (sub) out.parts.push(sub); }
    for (let i = 0; i < row.again; i++) { const more = rollTable(d, id, rng, depth + 1); if (more) out.parts.push(more); }
  }
  return out;
}
export const flatten = r => (r ? [`${r.title} (${r.dice}→${r.roll}): ${r.text}`, ...r.parts.flatMap(flatten)] : []);

/* ---------- the Chinyen ledger ---------- */
export const MAX_ENTRIES = 500;
export const balance = entries => entries.reduce((n, e) => n + (Number(e.amount) || 0), 0);
export function addEntry(ledger, amount, note = '') {
  const n = Math.trunc(Number(amount)); if (!Number.isFinite(n) || n === 0) return null;
  const e = { t: new Date().toISOString(), amount: Math.max(-1000, Math.min(1000, n)), note: T(note, 200) };
  ledger.unshift(e); if (ledger.length > MAX_ENTRIES) ledger.length = MAX_ENTRIES; return e;
}
/* A purchase fails when the balance would go below zero. */
export const canSpend = (entries, cost) => balance(entries) - Math.abs(cost) >= 0;

/* ---------- Heat (Replicant Rebellion) ---------- */
export const clampHeat = n => Math.min(HEAT_MAX, Math.max(HEAT_MIN, Math.trunc(Number(n)) || HEAT_MIN));
export const heatAfterShift = h => clampHeat(h - 1);

/* ---------- the saved screen ---------- */
export function emptyState() { return { heat: HEAT_MIN, ledgers: {}, log: [], pins: [] }; }
export function sanitiseState(x) {
  const s = emptyState(); if (!x || typeof x !== 'object') return s;
  s.heat = clampHeat(x.heat);
  if (x.ledgers && typeof x.ledgers === 'object' && !Array.isArray(x.ledgers)) {
    for (const [k, v] of Object.entries(x.ledgers).slice(0, 60)) {
      if (!/^[\w:|-]{1,100}$/.test(k) || BAD.includes(k) || !v || typeof v !== 'object') continue;
      s.ledgers[k] = { name: T(v.name, 120), entries: (Array.isArray(v.entries) ? v.entries : []).slice(0, MAX_ENTRIES).filter(e => e && Number.isFinite(e.amount)).map(e => ({ t: T(e.t, 40), amount: Math.max(-1000, Math.min(1000, Math.trunc(e.amount))), note: T(e.note, 200) })) };
    }
  }
  s.log = (Array.isArray(x.log) ? x.log : []).slice(0, 200).filter(e => e && typeof e.text === 'string').map(e => ({ t: T(e.t, 40), text: T(e.text, 600) }));
  s.pins = (Array.isArray(x.pins) ? x.pins : []).slice(0, 40).filter(e => e && typeof e.text === 'string').map(e => ({ text: T(e.text, 600) }));
  return s;
}
export function logLine(state, text) { state.log.unshift({ t: new Date().toISOString(), text: T(text, 600) }); if (state.log.length > 200) state.log.length = 200; }
