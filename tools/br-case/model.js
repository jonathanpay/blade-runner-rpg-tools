/* model.js — Case File board: cards, links, shift clock, Heat and Cover. No DOM, no network.
 * Rules numbers are PRD section 8 (4 Shifts a day, Downtime after 3 Shifts of investigation,
 * Heat 1 to 6 falling one a Shift, five Cover Status steps). Words come from an imported data file.
 */
export const FORMAT = 'br-case-backup/1';
export const DATA_FORMAT = 'br-case-data/1';
export const SHIFTS_PER_DAY = 4;
export const DOWNTIME_AFTER = 3;
export const HEAT_MIN = 1, HEAT_MAX = 6;
export const COVER_STATUS = ['Secure', 'Marked', 'Flagged', 'Compromised', 'Redacted'];
export const CARD_TYPES = { clue: 'Clue', suspect: 'Suspect', location: 'Location', lead: 'Lead', evidence: 'Evidence' };
export const RELATIONS = ['related', 'leads to', 'contradicts', 'confirms', 'works for', 'seen at'];
export const CARD_W = 180, CARD_H = 96;
const MAX_CARDS = 150, MAX_LINKS = 400, MAX_LOG = 300, MAX_TEXT = 4000;
const T = (x, n = MAX_TEXT) => (typeof x === 'string' ? x.slice(0, n) : '');
const id = () => crypto.randomUUID().slice(0, 8);

export function newCase(ruleset = 'core') {
  return {
    id: crypto.randomUUID(), name: '', ruleset, summary: '', cards: [], links: [], log: [],
    shift: 0, deadline: null, investigationShifts: 0, heat: HEAT_MIN, coverStatus: 'Secure', updated: new Date().toISOString()
  };
}
export function newCard(type, x = 40, y = 40) {
  return { id: id(), type: Object.hasOwn(CARD_TYPES, type) ? type : 'clue', title: '', notes: '', x, y, ref: null, found: false };
}

/* ---------- the shift clock ---------- */
export const dayOf = c => Math.floor(c.shift / SHIFTS_PER_DAY) + 1;
export const shiftOfDay = c => (c.shift % SHIFTS_PER_DAY) + 1;
export const shiftsLeft = c => (c.deadline == null ? null : Math.max(0, c.deadline - c.shift));
export const overdue = c => c.deadline != null && c.shift >= c.deadline;
export const downtimeDue = c => c.investigationShifts >= DOWNTIME_AFTER;
export const clampHeat = n => Math.min(HEAT_MAX, Math.max(HEAT_MIN, Math.trunc(Number(n)) || HEAT_MIN));

/* Spend one Shift. investigation: counts towards Downtime. Rebellion Heat falls one step a Shift. */
export function advanceShift(c, { investigation = true, note = '' } = {}) {
  c.shift += 1;
  if (investigation) c.investigationShifts += 1;
  const was = c.heat;
  if (c.ruleset === 'rebellion') c.heat = clampHeat(c.heat - 1);
  log(c, `Shift ${c.shift}${note ? ': ' + note : ''}${c.ruleset === 'rebellion' && was !== c.heat ? ` (Heat ${was} → ${c.heat})` : ''}`);
  return c;
}
export function takeDowntime(c) { c.investigationShifts = 0; log(c, 'Downtime'); return c; }
export function raiseHeat(c, by, note = '') { const was = c.heat; c.heat = clampHeat(c.heat + by); log(c, `Heat ${was} → ${c.heat}${note ? ': ' + note : ''}`); return c; }
export function setCover(c, status) { if (!COVER_STATUS.includes(status)) return c; log(c, `Cover ${c.coverStatus} → ${status}`); c.coverStatus = status; return c; }
export function degradeCover(c) { const i = COVER_STATUS.indexOf(c.coverStatus); return setCover(c, COVER_STATUS[Math.min(COVER_STATUS.length - 1, i + 1)]); }
export function log(c, text) { c.log.unshift({ t: new Date().toISOString(), text: T(text, 300) }); if (c.log.length > MAX_LOG) c.log.length = MAX_LOG; }

/* ---------- cards and links ---------- */
export function addCard(c, type, x, y) { if (c.cards.length >= MAX_CARDS) return null; const k = newCard(type, x, y); c.cards.push(k); return k; }
export function removeCard(c, cardId) { c.cards = c.cards.filter(k => k.id !== cardId); c.links = c.links.filter(l => l.from !== cardId && l.to !== cardId); }
export function addLink(c, from, to, rel = 'related') {
  if (from === to || !c.cards.some(k => k.id === from) || !c.cards.some(k => k.id === to)) return false;
  if (c.links.some(l => (l.from === from && l.to === to) || (l.from === to && l.to === from))) return false;
  if (c.links.length >= MAX_LINKS) return false;
  c.links.push({ from, to, rel: RELATIONS.includes(rel) ? rel : 'related' }); return true;
}
export const removeLink = (c, from, to) => { c.links = c.links.filter(l => !(l.from === from && l.to === to)); };
export const cardById = (c, cardId) => c.cards.find(k => k.id === cardId) || null;
/* Line between card centres, clipped to the card edges. */
export function edge(a, b) {
  const ax = a.x + CARD_W / 2, ay = a.y + CARD_H / 2, bx = b.x + CARD_W / 2, by = b.y + CARD_H / 2;
  const clip = (cx, cy, dx, dy) => { const s = Math.min(dx ? (CARD_W / 2) / Math.abs(dx) : Infinity, dy ? (CARD_H / 2) / Math.abs(dy) : Infinity); return [cx + dx * s, cy + dy * s]; };
  const [x1, y1] = clip(ax, ay, bx - ax, by - ay), [x2, y2] = clip(bx, by, ax - bx, ay - by);
  return { x1, y1, x2, y2 };
}
/* Tidy: a grid, in card order. */
export function gridLayout(c, cols = 4) { c.cards.forEach((k, i) => { k.x = 30 + (i % cols) * (CARD_W + 30); k.y = 30 + Math.floor(i / cols) * (CARD_H + 40); }); }
/* Cards with no links, and the number of clues still unfound. */
export const loose = c => c.cards.filter(k => !c.links.some(l => l.from === k.id || l.to === k.id));
export const unfound = c => c.cards.filter(k => (k.type === 'clue' || k.type === 'evidence') && !k.found).length;

/* ---------- summary text ---------- */
export function summary(c) {
  const out = [`CASE: ${c.name || 'Untitled case'} (${c.ruleset === 'rebellion' ? 'Replicant Rebellion' : 'Core'})`];
  out.push(`Day ${dayOf(c)}, Shift ${shiftOfDay(c)} of ${SHIFTS_PER_DAY}${c.deadline != null ? ` · ${shiftsLeft(c)} Shifts to the deadline` : ''}${c.ruleset === 'rebellion' ? ` · Heat ${c.heat} · Cover ${c.coverStatus}` : ''}`);
  if (c.summary) out.push('', c.summary);
  for (const [t, label] of Object.entries(CARD_TYPES)) {
    const ks = c.cards.filter(k => k.type === t);
    if (!ks.length) continue;
    out.push('', label.toUpperCase() + 'S');
    for (const k of ks) {
      out.push(`- ${k.title || 'Untitled'}${k.found ? ' [found]' : ''}${k.notes ? ': ' + k.notes.replace(/\s+/g, ' ') : ''}`);
      for (const l of c.links) { const o = l.from === k.id ? cardById(c, l.to) : null; if (o) out.push(`    ${l.rel} → ${o.title || 'Untitled'}`); }
    }
  }
  return out.join('\n');
}

/* ---------- validation ---------- */
const num = (x, lo, hi, d) => (Number.isFinite(x) ? Math.min(hi, Math.max(lo, Math.trunc(x))) : d);
export function sanitiseCase(x) {
  if (!x || typeof x !== 'object' || Array.isArray(x)) throw Error('Invalid case.');
  const c = newCase(x.ruleset === 'rebellion' ? 'rebellion' : 'core');
  c.name = T(x.name, 200); c.summary = T(x.summary);
  c.shift = num(x.shift, 0, 100000, 0); c.investigationShifts = num(x.investigationShifts, 0, 1000, 0);
  c.deadline = x.deadline == null ? null : num(x.deadline, 0, 100000, null);
  c.heat = clampHeat(x.heat); c.coverStatus = COVER_STATUS.includes(x.coverStatus) ? x.coverStatus : 'Secure';
  const seen = new Set();
  for (const k of (Array.isArray(x.cards) ? x.cards : []).slice(0, MAX_CARDS)) {
    if (!k || typeof k.id !== 'string' || !/^[\w-]{1,40}$/.test(k.id) || seen.has(k.id)) continue;
    seen.add(k.id);
    const ref = k.ref && typeof k.ref === 'object' && typeof k.ref.kind === 'string' && typeof k.ref.id === 'string' ? { kind: k.ref.kind.slice(0, 20), id: k.ref.id.slice(0, 80) } : null;
    c.cards.push({ id: k.id, type: Object.hasOwn(CARD_TYPES, k.type) ? k.type : 'clue', title: T(k.title, 200), notes: T(k.notes), x: num(k.x, -5000, 20000, 40), y: num(k.y, -5000, 20000, 40), ref, found: !!k.found });
  }
  for (const l of (Array.isArray(x.links) ? x.links : []).slice(0, MAX_LINKS)) if (l && seen.has(l.from) && seen.has(l.to) && l.from !== l.to) c.links.push({ from: l.from, to: l.to, rel: RELATIONS.includes(l.rel) ? l.rel : 'related' });
  for (const e of (Array.isArray(x.log) ? x.log : []).slice(0, MAX_LOG)) if (e && typeof e.text === 'string') c.log.push({ t: T(e.t, 40), text: T(e.text, 300) });
  if (typeof x.id === 'string' && /^[\w-]{1,60}$/.test(x.id)) c.id = x.id;
  return c;
}
export function validateArchive(x) {
  if (!x || x.format !== FORMAT || !Array.isArray(x.cases) || !x.cases.length || x.cases.length > 100) throw Error('Choose a Case File backup or exported case.');
  return x.cases.map(sanitiseCase);
}

/* ---------- the data file (br-case-data/1): Heat effects and Cover notes, words only ---------- */
const S = (x, n = 600) => (typeof x === 'string' ? x.slice(0, n) : '');
export function validateData(x) {
  if (!x || typeof x !== 'object' || Array.isArray(x) || x.format !== DATA_FORMAT) throw Error('Choose a Case File data file (format br-case-data/1).');
  const heat = (Array.isArray(x.heat) ? x.heat : []).filter(h => h && Number.isInteger(h.level) && h.level >= 1 && h.level <= 6).slice(0, 6).map(h => ({ level: h.level, activity: S(h.activity), effect: S(h.effect) }));
  const heatIncrease = (Array.isArray(x.heatIncrease) ? x.heatIncrease : []).slice(0, 20).filter(h => h && typeof h === 'object').map(h => ({ crimes: S(h.crimes, 400), amount: Number.isFinite(parseInt(h.increase, 10)) ? parseInt(h.increase, 10) : null })).filter(h => h.crimes && h.amount != null && h.amount >= 0 && h.amount <= 6);
  const coverStatus = (Array.isArray(x.coverStatus) ? x.coverStatus : []).slice(0, 5).filter(h => h && typeof h === 'object').map(h => ({ n: S(h.status || h.n, 60), effect: S(h.description || h.effect) }));
  return { format: DATA_FORMAT, name: S(x.name, 120) || 'Imported data', heat, heatIncrease, coverStatus };
}
export const heatInfo = (d, level) => (d && d.heat.find(h => h.level === level)) || null;
