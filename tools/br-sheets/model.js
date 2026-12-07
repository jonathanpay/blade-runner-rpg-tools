/* model.js — Blade Runner Sheets: field layouts, derived values, validation. No DOM, no network.
 *
 * The page carries layout and arithmetic only: the attribute and skill labels, the die for each
 * rating, Health and Resolve, the starting budgets, and the rolls whose dice are settled rules
 * (origin, years on the force, Chinyen). Archetype lists and their words come from a data file you
 * import (format br-sheets-tables/1), kept in this browser. Rules: _notes/br-tools-prd.md section 8.
 */
export const TYPES = { character: 'Blade Runner', npc: 'NPC', spinner: 'Spinner' };
export const FORMAT = 'br-sheets-backup/1';
export const TABLES_FORMAT = 'br-sheets-tables/1';
/* Campaign kind for each sheet type. */
export const KIND = { character: 'character', npc: 'npc', spinner: 'spinner' };

export const RULESETS = { core: 'Core Rulebook', rebellion: 'Replicant Rebellion' };
export const ORIGINS = { core: { human: 'Human', replicant: 'Replicant' }, rebellion: { human: 'Human', n8: 'N-8 Replicant', n9: 'N-9 Replicant' } };
export const BANDS = { rookie: 'Rookie', seasoned: 'Seasoned', veteran: 'Veteran', oldtimer: 'Old-Timer' };
export const COVER_STATUS = ['Secure', 'Marked', 'Flagged', 'Compromised', 'Redacted'];

export const LEVELS = ['A', 'B', 'C', 'D'];
export const LEVEL_DIE = { A: 12, B: 10, C: 8, D: 6 };

const f = (key, label = key, type = 'text') => [key, label, type];
export const ATTRS = [['strength', 'Strength'], ['agility', 'Agility'], ['intelligence', 'Intelligence'], ['empathy', 'Empathy']];
export const SKILLS = [
  ['force', 'Force', 'strength'], ['handToHand', 'Hand-to-Hand Combat', 'strength'], ['stamina', 'Stamina', 'strength'],
  ['firearms', 'Firearms', 'agility'], ['mobility', 'Mobility', 'agility'], ['stealth', 'Stealth', 'agility'],
  ['medicalAid', 'Medical Aid', 'intelligence'], ['observation', 'Observation', 'intelligence'], ['tech', 'Tech', 'intelligence'],
  ['connections', 'Connections', 'empathy'], ['manipulation', 'Manipulation', 'empathy'], ['insight', 'Insight', 'empathy'],
  ['driving', 'Driving', 'maneuverability']
];

/* ---------- field layouts ---------- */
const lv = LEVELS;
export const attributeFields = ATTRS.map(([k, l]) => f(k, l, lv));
export const skillFields = SKILLS.map(([k, l, a]) => f(k, `${l} (${a === 'maneuverability' ? 'Vehicle' : a.slice(0, 3)})`, lv));
export const npcAttributeFields = attributeFields;
export const characterTables = {
  specialties: { title: 'Specialties', rows: 3, cols: [f('name', 'Specialty'), f('notes', 'Notes')] },
  gear: { title: 'Gear', rows: 5, cols: [f('item', 'Item'), f('notes', 'Notes')] }
};
export const spinnerFields = [f('name', 'Name'), f('model', 'Model'), f('length', 'Length'), f('speedAvg', 'Speed, average'), f('speedTop', 'Speed, top'), f('passengers', 'Passengers', 'number'), f('maneuverability', 'Maneuverability', lv), f('hull', 'Hull', 'number'), f('hullTaken', 'Hull taken', 'number'), f('armour', 'Armour', lv)];
export const npcFields = [f('name', 'Name'), f('concept', 'Concept'), f('replicant', 'Replicant', 'check'), f('appearance', 'Appearance', 'area'), f('goal', 'Goal', 'area'), f('gear', 'Gear', 'area'), f('notes', 'Notes', 'area')];
export const TABLE_SETS = { character: characterTables, npc: {}, spinner: {} };

export function newSheet(type) {
  const values = {};
  if (type === 'character') { values.ruleset = 'core'; values.origin = 'human'; }
  const tables = {};
  for (const [k, t] of Object.entries(TABLE_SETS[type] || {})) tables[k] = Array.from({ length: t.rows }, () => ({}));
  const entries = type === 'npc' ? Array.from({ length: 3 }, () => ({})) : [];
  return { id: crypto.randomUUID(), type, values, tables, entries, updated: new Date().toISOString() };
}

/* ---------- arithmetic ---------- */
const num = v => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v));
export const dieOf = level => LEVEL_DIE[String(level || '').toUpperCase()] || null;
/* An unrated skill is D. */
export const skillLevel = (values, key) => (LEVELS.includes(values[key]) ? values[key] : 'D');

/* Health = (Strength die + Agility die) / 4, rounded up. Resolve = (Intelligence die + Empathy die) / 4,
 * rounded up. Replicants: Health +2, Resolve -2 (core and N-9); N-8 +1 and -1 (Replicant Rebellion). */
export function originBonus(ruleset, origin) {
  if (ruleset === 'rebellion') return origin === 'n9' ? { health: 2, resolve: -2 } : origin === 'n8' ? { health: 1, resolve: -1 } : { health: 0, resolve: 0 };
  return origin === 'replicant' ? { health: 2, resolve: -2 } : { health: 0, resolve: 0 };
}
export function derived(values, opts = {}) {
  const [s, a, i, e] = ['strength', 'agility', 'intelligence', 'empathy'].map(k => dieOf(values[k]));
  const out = { health: null, resolve: null };
  /* An NPC's Replicant box adds 2 Health only; the books give no Resolve change for NPCs. */
  const bonus = opts.npc ? { health: values.replicant ? 2 : 0, resolve: 0 } : originBonus(values.ruleset || 'core', values.origin);
  if (s && a) out.health = Math.ceil((s + a) / 4) + bonus.health;
  if (i && e) out.resolve = Math.max(0, Math.ceil((i + e) / 4) + bonus.resolve);
  return out;
}
/* Damage and stress against the maxima. Broken when taken reaches the maximum. */
export function condition(values, opts) {
  const d = derived(values, opts), dmg = num(values.damageTaken), str = num(values.stressTaken);
  return { health: d.health, resolve: d.resolve, brokenBody: d.health != null && dmg != null && dmg >= d.health, brokenMind: d.resolve != null && str != null && str >= d.resolve };
}

/* ---------- starting budgets (PRD 8.4, 8.10) ---------- */
export function bandForRoll(d12) { return d12 <= 2 ? 'rookie' : d12 <= 6 ? 'seasoned' : d12 <= 10 ? 'veteran' : 'oldtimer'; }
export function originForRoll(d6) { return d6 <= 2 ? 'human' : d6 <= 4 ? 'n8' : 'n9'; }
const CORE_BUDGET = {
  rookie: { attributes: 4, skills: 8, specialties: 0, promotionDie: 'D3', chinyen: -1 },
  seasoned: { attributes: 3, skills: 10, specialties: 1, promotionDie: 'D6', chinyen: 0 },
  veteran: { attributes: 2, skills: 12, specialties: 2, promotionDie: 'D8', chinyen: 1 },
  oldtimer: { attributes: 1, skills: 14, specialties: 3, promotionDie: 'D10', chinyen: 2 }
};
const REBEL_BUDGET = {
  human: { attributes: 2, skills: 12, specialties: 2, chinyen: 1 },
  n8: { attributes: 4, skills: 10, specialties: 1, chinyen: -2 },
  n9: { attributes: 5, skills: 8, specialties: 0, chinyen: -1 }
};
/* Core: a Replicant is always a Rookie, gets one more attribute increase (Strength or Agility), and one less starting
 * Promotion and Chinyen Point (minimum zero). Rebellion: the origin sets everything. */
export function startingBudget(values) {
  const ruleset = values.ruleset || 'core';
  if (ruleset === 'rebellion') { const b = REBEL_BUDGET[values.origin]; return b ? { ...b, replicant: values.origin !== 'human' } : null; }
  const band = values.origin === 'replicant' ? 'rookie' : values.yearsBand;
  const b = CORE_BUDGET[band];
  if (!b) return null;
  return values.origin === 'replicant' ? { ...b, attributes: b.attributes + 1, replicant: true } : { ...b, replicant: false };
}
const STEP = { A: 2, B: 1, C: 0, D: -1 };
/* Increases used: each step above C counts, each D gives one back. Skills start at D, so each step above D counts. */
export function attributeIncreases(values) {
  let spent = 0, drops = 0;
  for (const [k] of ATTRS) { const st = STEP[values[k]]; if (st == null) continue; if (st > 0) spent += st; else if (st < 0) drops += 1; }
  return { spent, drops };
}
export function skillIncreases(values) {
  return SKILLS.reduce((n, [k]) => n + (3 - Math.max(0, LEVELS.indexOf(skillLevel(values, k)))), 0);
}
/* Advisory only. Never blocks; the table has the last word. archetype: { keyAttribute, keySkills } when a pack supplies it. */
export function validateBuild(values, ctx = {}) {
  const out = [];
  const b = startingBudget(values);
  if (!b) { out.push((values.ruleset || 'core') === 'rebellion' ? 'Choose an origin to see the starting budget.' : 'Choose human or Replicant, and years on the force, to see the starting budget.'); return out; }
  const { spent, drops } = attributeIncreases(values);
  const allowed = b.attributes + drops;
  if (spent > allowed) out.push(`Attributes: ${spent} increases used, ${allowed} allowed.`);
  const skills = skillIncreases(values);
  if (skills > b.skills) out.push(`Skills: ${skills} increases used, ${b.skills} allowed.`);
  if (b.replicant && !['strength', 'agility'].some(k => STEP[values[k]] > 0)) out.push('A Replicant must spend at least one attribute increase on Strength or Agility.');
  if (ctx.archetype) {
    const ka = ctx.archetype.keyAttribute && ATTRS.find(([, l]) => l.toLowerCase() === ctx.archetype.keyAttribute.toLowerCase());
    if (ka && !(STEP[values[ka[0]]] >= 1)) out.push(`The key attribute (${ka[1]}) must be B or higher.`);
    for (const s of ctx.archetype.keySkills || []) {
      const sk = SKILLS.find(([, l]) => l.toLowerCase() === s.toLowerCase());
      if (sk && LEVELS.indexOf(skillLevel(values, sk[0])) > 2) out.push(`The key skill ${sk[1]} must be C or higher.`);
    }
  }
  if (ctx.specialtyCount != null && ctx.specialtyCount > b.specialties) out.push(`Specialties: ${ctx.specialtyCount} listed, ${b.specialties} at the start.`);
  return out;
}
/* Humanity Points (core) or Rebel Points (Rebellion) to raise a skill one step. Attributes cannot be raised. */
export function skillCost(level) { return ({ D: 5, C: 10, B: 15 })[level] ?? null; }

/* ---------- rolls whose dice are settled rules ---------- */
const dieRoll = (sides, rng) => 1 + Math.floor((rng || Math.random)() * sides);
export const rollOrigin = rng => originForRoll(dieRoll(6, rng));
export const rollBand = rng => bandForRoll(dieRoll(12, rng));
/* Starting Promotion Points: the band's die, one less for a Replicant, never below zero. */
export function rollPromotion(values, rng) { const b = startingBudget(values); if (!b || !b.promotionDie) return null; const n = dieRoll(Number(b.promotionDie.slice(1)), rng); return Math.max(0, n - (b.replicant ? 1 : 0)); }
/* Starting Chinyen: the archetype's die plus the budget's modifier, never below zero. */
export function rollChinyen(values, rng) { const b = startingBudget(values), die = String(values.chinyenDie || ''); if (!b || !/^D\d+$/.test(die)) return null; return Math.max(0, dieRoll(Number(die.slice(1)), rng) + b.chinyen); }

/* ---------- validation ---------- */
const scalar = x => typeof x === 'string' || typeof x === 'boolean' || (typeof x === 'number' && Number.isFinite(x));
const KEY = /^[a-zA-Z][a-zA-Z0-9]*$/;
const BAD = ['constructor', 'prototype', '__proto__'];
const record = x => x && typeof x === 'object' && !Array.isArray(x) && Object.entries(x).every(([k, v]) => KEY.test(k) && !BAD.includes(k) && scalar(v) && (typeof v !== 'string' || v.length <= 20000));
export function validateArchive(x) {
  if (!x || x.format !== FORMAT || !Array.isArray(x.sheets) || !x.sheets.length || x.sheets.length > 500) throw Error('Choose a Blade Runner Sheets backup or exported sheet.');
  return x.sheets.map(s => {
    if (!s || !Object.hasOwn(TYPES, s.type) || !record(s.values) || !s.tables || typeof s.tables !== 'object' || Array.isArray(s.tables) || !Array.isArray(s.entries) || s.entries.length > 100 || !s.entries.every(record)) throw Error('The backup contains an invalid sheet.');
    for (const [k, rows] of Object.entries(s.tables)) if (!KEY.test(k) || BAD.includes(k) || !Array.isArray(rows) || rows.length > 100 || !rows.every(record)) throw Error('Invalid sheet table.');
    return { ...newSheet(s.type), values: structuredClone(s.values), tables: structuredClone(s.tables), entries: structuredClone(s.entries) };
  });
}

/* ---------- the tables data file (br-sheets-tables/1) ----------
 * Names and words only; everything is capped and anything that is not plain text is ignored.
 *   tables       { id: { dice: "D12", rows: [{ lo, hi, n }] } }      e.g. archetype.core.human
 *   archetypes   { core | rebellion: { Name: { keyAttribute, keySkills, chinyenDie, coverTypes?,
 *                                              tables: { specialty|appearance|name|gear|home: [{ lo, hi, n }] } } } }
 */
const MAX_STR = 400;
const str = (x, n = MAX_STR) => (typeof x === 'string' ? x.slice(0, n) : '');
const strings = (x, cap = 20) => (Array.isArray(x) ? x.filter(v => typeof v === 'string').slice(0, cap).map(v => v.slice(0, 80)) : []);
const rows = x => (Array.isArray(x) ? x.filter(r => r && typeof r === 'object' && Number.isInteger(r.lo) && Number.isInteger(r.hi) && r.hi >= r.lo && str(r.n)).slice(0, 100).map(r => ({ lo: r.lo, hi: r.hi, n: str(r.n) })) : []);
export const EMPTY_TABLES = { format: TABLES_FORMAT, name: '', rolls: {}, archetypes: { core: [], rebellion: [] } };
export function validateTables(x) {
  if (!x || typeof x !== 'object' || Array.isArray(x) || x.format !== TABLES_FORMAT) throw Error('Choose a Blade Runner Sheets tables file (format br-sheets-tables/1).');
  const rolls = {};
  if (x.tables && typeof x.tables === 'object' && !Array.isArray(x.tables)) {
    for (const [id, t] of Object.entries(x.tables).slice(0, 60)) {
      if (!/^[a-z][a-zA-Z0-9.]{0,60}$/.test(id) || BAD.includes(id) || !t || typeof t !== 'object') continue;
      const dice = /^D\d{1,3}$/.test(t.dice) ? t.dice : '';
      const r = rows(t.rows);
      if (dice && r.length) rolls[id] = { dice, rows: r };
    }
  }
  const archetypes = { core: [], rebellion: [] };
  for (const rs of ['core', 'rebellion']) {
    const src = x.archetypes && typeof x.archetypes === 'object' ? x.archetypes[rs] : null;
    if (!src || typeof src !== 'object' || Array.isArray(src)) continue;
    for (const [n, a] of Object.entries(src).slice(0, 60)) {
      if (BAD.includes(n) || !a || typeof a !== 'object') continue;
      const t = a.tables && typeof a.tables === 'object' ? a.tables : {};
      archetypes[rs].push({
        n: n.slice(0, 80), keyAttribute: str(a.keyAttribute, 40), keySkills: strings(a.keySkills), chinyenDie: /^D\d{1,3}$/.test(a.chinyenDie) ? a.chinyenDie : '', coverTypes: strings(a.coverTypes),
        specialty: rows(t.specialty).map(r => r.n), appearance: rows(t.appearance).map(r => r.n), name: rows(t.name).map(r => r.n), gear: rows(t.gear).map(r => r.n), home: rows(t.home).map(r => r.n)
      });
    }
  }
  return { format: TABLES_FORMAT, name: str(x.name, 120) || 'Imported tables', rolls, archetypes };
}
export const archetypeNames = (t, ruleset) => (t ? (t.archetypes[ruleset] || []).map(a => a.n) : []);
export const archetypeInfo = (t, ruleset, name) => (t ? (t.archetypes[ruleset] || []).find(a => a.n.toLowerCase() === String(name || '').trim().toLowerCase()) || null : null);
/* Which archetype column applies: core, Human or Replicant; Rebellion, Human or either Replicant kind. */
export const archetypeTableId = values => { const rs = values.ruleset || 'core'; return `archetype.${rs}.${values.origin === 'human' ? 'human' : 'replicant'}`; };
/* Roll on a table from the pack; null when the pack has no such table. */
export function rollOn(t, id, rng) {
  const tbl = t && t.rolls[id];
  if (!tbl) return null;
  const roll = dieRoll(Number(tbl.dice.slice(1)), rng);
  const row = tbl.rows.find(r => roll >= r.lo && roll <= r.hi) || null;
  return { roll, dice: tbl.dice, row };
}
export const pick = (list, rng) => (list && list.length ? list[Math.floor((rng || Math.random)() * list.length)] : '');
