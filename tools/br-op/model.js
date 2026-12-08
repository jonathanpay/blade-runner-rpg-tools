/* model.js — Operation companion (Replicant Rebellion): build an Operation, then run it Shift by Shift.
 * No DOM, no network. The page carries the machinery (which table is rolled, dice, bands, Heat and Cover arithmetic).
 * The words come from the table screen data file (br-screen-data/1) and the case data file (br-case-data/1), both optional.
 * PRD 8.10 for Heat, Cover Status and the Operation generators; 8.1 for dice. An Operation is a Rebellion case from br-case
 * (same shift clock, Heat and log) plus a theme, hooks, an activation roll and a crew.
 */
import { newCase, sanitiseCase, advanceShift, takeDowntime, raiseHeat, setCover, log, dayOf, shiftOfDay, downtimeDue, COVER_STATUS, SHIFTS_PER_DAY } from '../br-case/model.js';

export const FORMAT = 'br-op-backup/1';
export { COVER_STATUS, SHIFTS_PER_DAY };
export const THEME_IDS = ['cause', 'inside', 'moral', 'political'];
export const TABLE = { theme: 'rebellion.theme', activation: 'rebellion.activation', opEvent: 'rebellion.opEvent', coverEvent: 'rebellion.coverEvent', home: 'rebellion.downtime.home', street: 'rebellion.downtime.street' };
export const hookTable = theme => `rebellion.hook.${theme}`;
export const MAX_CREW = 12, MAX_HOOKS = 4, MAX_OPS = 60;
const T = (x, n = 4000) => (typeof x === 'string' ? x.slice(0, n) : '');
const die = (sides, rng) => 1 + Math.floor((rng || Math.random)() * sides);

/* ---------- the operation ---------- */
export function newOp() {
  return { ...newCase('rebellion'), themeRoll: null, themes: [], hooks: [], activation: null, crew: [], notes: '' };
}

/* ---------- building: theme, hooks, activation ---------- */
/* D6 theme: 1 to 4 pick a theme, 5 or 6 roll twice and combine. A second roll that lands on 5 or 6 is rolled again,
 * and the two themes are made different, so a combined Operation really is two themes. */
export function rollTheme(rng) {
  const roll = die(6, rng);
  if (roll <= 4) return { roll, themes: [THEME_IDS[roll - 1]] };
  const pick = taken => { let r; do { r = die(6, rng); } while (r > 4 || taken.includes(THEME_IDS[r - 1])); return THEME_IDS[r - 1]; };
  const first = pick([]);
  return { roll, themes: [first, pick([first])] };
}
export function rollHook(theme, rng) { return { theme, roll: die(8, rng) }; }
/* D10 activation: how much preparation the crew gets. */
export const ACTIVATION_BANDS = [
  { id: 'early', lo: 1, hi: 2, label: 'Early: more time to prepare' },
  { id: 'standard', lo: 3, hi: 6, label: 'Standard: a normal preparation window' },
  { id: 'pressure', lo: 7, hi: 9, label: 'Under pressure: limited preparation' },
  { id: 'emergency', lo: 10, hi: 10, label: 'Emergency: no preparation' }
];
export const activationBand = roll => (ACTIVATION_BANDS.find(b => roll >= b.lo && roll <= b.hi) || ACTIVATION_BANDS[1]).id;
export const bandLabel = id => (ACTIVATION_BANDS.find(b => b.id === id) || { label: '' }).label;
export function rollActivation(rng) { const roll = die(10, rng); return { roll, band: activationBand(roll) }; }

/* Roll the set-up in order. The caller passes only the parts to reroll, so a locked part is kept. Rolling a new theme rerolls the hooks. */
export function buildOp(op, { theme = true, hooks = true, activation = true } = {}, rng) {
  if (theme) { const t = rollTheme(rng); op.themeRoll = t.roll; op.themes = t.themes; }
  if (hooks || theme) op.hooks = op.themes.slice(0, MAX_HOOKS).map(id => hookEntry(id, rng));
  if (activation) op.activation = rollActivation(rng);
  log(op, `Set-up rolled: ${op.themes.length} theme${op.themes.length === 1 ? '' : 's'}${op.activation ? `, activation ${op.activation.roll}` : ''}`);
  return op;
}
const hookEntry = (theme, rng) => ({ ...rollHook(theme, rng), text: '' });
export function rerollHook(op, theme, rng) {
  const i = op.hooks.findIndex(h => h.theme === theme); if (i < 0) return null;
  op.hooks[i] = hookEntry(theme, rng); log(op, `Hook rerolled (${theme}): ${op.hooks[i].roll}`); return op.hooks[i];
}

/* ---------- running: events, Heat, Cover ---------- */
/* Move a Cover Status along Secure → Redacted. by +1 is worse, -1 is better; it stops at either end. */
export function coverStep(status, by) { const i = COVER_STATUS.indexOf(status); return COVER_STATUS[Math.min(COVER_STATUS.length - 1, Math.max(0, (i < 0 ? 0 : i) + by))]; }
/* Operation Event D6: a roll of 6 also raises Heat by one. Returns what the page did, for the log line. */
export function operationEvent(op, rng, forced) {
  const roll = forced || die(6, rng), heat = roll === 6;
  if (heat) raiseHeat(op, 1, 'Operation Event');
  log(op, `Operation Event ${roll}${heat ? ' (Heat +1)' : ''}`);
  return { roll, heat };
}
/* Cover Event D8: a roll of 6 drops Cover one step. `degrade` tells the page to apply it to the chosen character. */
export function coverEvent(op, rng, forced) {
  const roll = forced || die(8, rng), degrade = roll === 6;
  log(op, `Cover Event ${roll}${degrade ? ' (Cover −1 step)' : ''}`);
  return { roll, degrade };
}
export function downtimeEvent(op, column, rng, forced) {
  const roll = forced || die(10, rng); log(op, `Downtime Event, ${column === 'street' ? 'street' : 'home'}: ${roll}`); return { roll, column };
}
/* One Shift on: Heat falls one step (the case clock does this). Returns true when a new day began. */
export function nextShift(op, { investigation = true, note = '' } = {}) {
  const before = op.shift; advanceShift(op, { investigation, note });
  return Math.floor(before / SHIFTS_PER_DAY) !== Math.floor(op.shift / SHIFTS_PER_DAY);
}
export { takeDowntime, raiseHeat, setCover, log, dayOf, shiftOfDay, downtimeDue };

/* ---------- crew ---------- */
export function addCrew(op, ref, name) {
  if (!ref || op.crew.length >= MAX_CREW || op.crew.some(c => c.kind === ref.kind && c.id === ref.id)) return null;
  const m = { kind: T(ref.kind, 20), id: T(ref.id, 80), name: T(name, 120) }; op.crew.push(m); return m;
}
export const removeCrew = (op, i) => { op.crew.splice(i, 1); };

/* ---------- words from the imported data files (both optional) ---------- */
export const rowText = (d, id, roll) => { const t = d && d.tables && d.tables[id]; const r = t && t.rows.find(x => roll >= x.lo && roll <= x.hi); return r ? r.n : ''; };
export const themeLabel = (d, id) => { const t = d && d.tables && d.tables[hookTable(id)]; return t ? t.title.slice(t.title.lastIndexOf(': ') + 1).trim() || t.title : `Theme ${THEME_IDS.indexOf(id) + 1}`; };
/* Copy the table's words into any hook that has none yet, so the player can edit them and the summary carries them. */
export function fillHookText(op, d) { for (const h of op.hooks) if (!h.text) h.text = rowText(d, hookTable(h.theme), h.roll); return op; }

/* ---------- summary and archive ---------- */
export function summary(op, texts = {}) {
  const out = [op.name || 'Untitled operation', `Day ${dayOf(op)}, Shift ${shiftOfDay(op)} of ${SHIFTS_PER_DAY} · Heat ${op.heat} · Cover ${op.coverStatus}`];
  if (op.activation) out.push(`Activation ${op.activation.roll}: ${bandLabel(op.activation.band)}`);
  if (op.themes.length) out.push(`Themes: ${op.themes.map(t => texts.theme ? texts.theme(t) : t).join(' + ')}`);
  for (const h of op.hooks) out.push(`Hook (${texts.theme ? texts.theme(h.theme) : h.theme}, ${h.roll}): ${h.text || '—'}`);
  if (op.crew.length) out.push(`Crew: ${op.crew.map(c => c.name || c.id).join(', ')}`);
  if (op.notes) out.push('', op.notes);
  return out.join('\n');
}
export function entityData(op) {
  return { ruleset: 'rebellion', shift: op.shift, deadline: op.deadline == null ? '' : op.deadline, heat: op.heat, coverStatus: op.coverStatus, summary: summary(op).slice(0, 500) };
}
export function sanitiseOp(x) {
  const base = sanitiseCase({ ...(x && typeof x === 'object' ? x : {}), ruleset: 'rebellion', cards: [], links: [] });
  const op = { ...newOp(), ...base, cards: [], links: [] };
  const o = x && typeof x === 'object' && !Array.isArray(x) ? x : {};
  op.themeRoll = Number.isInteger(o.themeRoll) && o.themeRoll >= 1 && o.themeRoll <= 6 ? o.themeRoll : null;
  op.themes = (Array.isArray(o.themes) ? o.themes : []).filter(t => THEME_IDS.includes(t)).filter((t, i, a) => a.indexOf(t) === i).slice(0, 2);
  op.hooks = (Array.isArray(o.hooks) ? o.hooks : []).filter(h => h && THEME_IDS.includes(h.theme) && Number.isInteger(h.roll) && h.roll >= 1 && h.roll <= 8).slice(0, MAX_HOOKS).map(h => ({ theme: h.theme, roll: h.roll, text: T(h.text, 600) }));
  const a = o.activation;
  op.activation = a && Number.isInteger(a.roll) && a.roll >= 1 && a.roll <= 10 ? { roll: a.roll, band: activationBand(a.roll) } : null;
  op.crew = (Array.isArray(o.crew) ? o.crew : []).slice(0, MAX_CREW).filter(c => c && typeof c.kind === 'string' && typeof c.id === 'string' && /^[\w:|-]{1,80}$/.test(c.id) && /^[\w-]{1,20}$/.test(c.kind))
    .map(c => ({ kind: c.kind, id: c.id, name: T(c.name, 120) }));
  op.notes = T(o.notes);
  if (typeof o.cid === 'string' && /^[\w:|-]{1,80}$/.test(o.cid)) op.cid = o.cid;
  return op;
}
export function validateArchive(x) {
  if (!x || x.format !== FORMAT || !Array.isArray(x.ops) || !x.ops.length || x.ops.length > MAX_OPS) throw Error('Choose an Operation backup file.');
  return x.ops.map(sanitiseOp);
}
