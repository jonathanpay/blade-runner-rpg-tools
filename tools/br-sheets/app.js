import {
  TYPES, KIND, FORMAT, TABLES_FORMAT, RULESETS, ORIGINS, BANDS, COVER_STATUS, LEVELS, ATTRS, SKILLS, TABLE_SETS,
  attributeFields, skillFields, spinnerFields, npcFields,
  newSheet, derived, condition, startingBudget, validateBuild, skillCost, skillLevel,
  rollOrigin, rollBand, rollPromotion, rollChinyen, rollOn, pick,
  validateArchive, validateTables, archetypeNames, archetypeInfo, archetypeTableId
} from './model.js';

const $ = s => document.querySelector(s);
const KEY = 'br-sheets-v1', DATAKEY = 'br-sheets-tables-v1';
const el = (tag, attrs = {}, ...children) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'text') n.textContent = v;
    else if (k === 'class') n.className = v;
    else if (v === true) n.setAttribute(k, '');
    else if (v !== false && v != null) n.setAttribute(k, v);
  }
  n.append(...children.flat().filter(x => x != null));
  return n;
};

let sheets = [], active, type = 'character', tables = null, startupError = '', loadFailed = false, saveWarning = '';

/* ---------- saved archive ---------- */
try {
  const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (saved) {
    const checked = validateArchive({ format: FORMAT, sheets: saved.sheets });
    sheets = checked.map((s, i) => ({ ...s, id: typeof saved.sheets[i].id === 'string' ? saved.sheets[i].id : s.id }));
    active = saved.active;
    if (saved.type && Object.hasOwn(TYPES, saved.type)) type = saved.type;
  }
} catch {
  startupError = 'The saved archive could not be read. Export your current work before reloading; the original browser data has been left untouched.';
  loadFailed = true;
}
if (!sheets.length) sheets = [newSheet('character')];
if (!sheets.some(s => s.id === active)) active = sheets[0].id;
const current = () => sheets.find(s => s.id === active);
const title = s => s.values.name || `Untitled ${TYPES[s.type].toLowerCase()}`;

function status(s) { $('#save-status').textContent = [s, saveWarning].filter(Boolean).join(' '); }
function persist() {
  if (loadFailed) { status(startupError); return; }
  try { localStorage.setItem(KEY, JSON.stringify({ sheets, active, type })); saveWarning = ''; status('Saved in this browser.'); }
  catch { saveWarning = 'Changes are not saved: browser storage is unavailable or full. Export a backup now.'; status(''); }
}
function touch() { current().updated = new Date().toISOString(); persist(); updateLibrary(); pushSheet(); }
function updateLibrary() {
  const l = $('#library');
  l.replaceChildren(...sheets.filter(s => s.type === type).map(s => el('option', { value: s.id, text: title(s) })));
  l.value = active;
}
function switchType(t) {
  type = t;
  let s = sheets.find(x => x.type === t);
  if (!s) { s = newSheet(t); sheets.push(s); }
  active = s.id; persist(); render();
}

/* ---------- controls ---------- */
const printMark = on => (on ? '☒' : '☐');
/* kind: 'text' | 'number' | 'area' | 'check' | array of strings or [value, label] pairs. */
function control(obj, field, scope = 'sheet', opts = {}) {
  const [key, label, kind] = field, choices = Array.isArray(kind) ? kind.map(c => (Array.isArray(c) ? c : [c, c])) : null;
  const input = choices ? el('select') : kind === 'area' ? el('textarea', { rows: 3 }) : el('input', { type: kind === 'number' ? 'number' : kind === 'check' ? 'checkbox' : 'text' });
  input.id = `${scope}-${key}`; input.setAttribute('aria-label', label);
  if (kind === 'number') { input.step = 'any'; if (opts.min != null) input.min = opts.min; if (opts.max != null) input.max = opts.max; }
  if (opts.list) input.setAttribute('list', opts.list);
  if (choices) input.append(el('option', { value: '', text: '—' }), ...choices.map(([v, l]) => el('option', { value: v, text: l })));
  if (kind === 'check') input.checked = !!obj[key]; else input.value = obj[key] ?? '';
  const shown = () => (kind === 'check' ? printMark(obj[key]) : choices ? (choices.find(c => c[0] === obj[key]) || ['', ''])[1] : String(obj[key] ?? ''));
  const mirror = el('span', { class: 'print-value', text: shown() });
  input.addEventListener('input', () => {
    obj[key] = kind === 'check' ? input.checked : input.value;
    mirror.textContent = shown();
    if (kind === 'area') grow(input);
    touch(); updatePanels();
    if (key === 'name' && scope === 'sheet') $('#sheet-heading').textContent = title(current());
    if (opts.rerender) render();
  });
  return el('label', { class: 'field' + (kind === 'area' ? ' long' : '') + (kind === 'check' ? ' checkfield' : '') }, el('span', { text: label }), input, mirror);
}
function grow(input) { input.style.height = 'auto'; input.style.height = input.scrollHeight + 'px'; }
function section(heading, fields, obj = current().values, o = {}) {
  const { wide, scope = 'sheet', opts = () => ({}) } = o;
  return el('section', { class: 'section' + (wide ? ' wide' : '') }, el('h3', { text: heading }), el('div', { class: 'fields' }, fields.map(f => control(obj, f, scope, opts(f)))));
}

/* A table of rows. */
function table(key, def) {
  const s = current();
  if (!s.tables[key]) s.tables[key] = Array.from({ length: def.rows }, () => ({}));
  const entries = s.tables[key];
  const sec = el('section', { class: 'section wide table-section' }, el('h3', { text: def.title }));
  const tb = el('tbody');
  const draw = () => tb.replaceChildren(...entries.map((row, i) => {
    const tr = el('tr');
    for (const col of def.cols) {
      const c = control(row, col, `${key}-${i}`, {});
      tr.append(el('td', {}, c.querySelector('input,textarea,select'), c.querySelector('.print-value')));
    }
    tr.append(el('td', { class: 'no-print' }, el('button', { class: 'mini', text: '×', 'aria-label': `Remove ${def.title.toLowerCase()} row ${i + 1}`, onclick: () => { entries.splice(i, 1); touch(); draw(); } })));
    return tr;
  }));
  draw();
  sec.append(
    el('div', { class: 'table-scroll' }, el('table', {}, el('thead', {}, el('tr', {}, def.cols.map(c => el('th', { scope: 'col', text: c[1] })), el('th', { class: 'no-print' }))), tb)),
    el('button', { class: 'mini actions no-print', text: 'Add row', onclick: () => { if (entries.length >= 100) return status('Maximum 100 rows per table.'); entries.push({}); touch(); draw(); } })
  );
  return sec;
}

/* ---------- derived values, tracks and build advice ---------- */
const panels = new Set();
function panel(obj, kindOf) { const n = el('div', { class: 'derived', 'data-panel': kindOf }); n._values = obj; n._kind = kindOf; panels.add(n); return n; }
function archetypeOf(v) { return archetypeInfo(tables, v.ruleset || 'core', v.archetype); }
function updatePanels() {
  document.querySelectorAll('[data-panel]').forEach(n => {
    const v = n._values, npc = n._kind === 'npc', c = condition(v, { npc });
    const bits = [['Health', c.health, c.brokenBody ? ' · broken' : ''], ['Resolve', c.resolve, c.brokenMind ? ' · broken' : '']];
    n.replaceChildren(...bits.map(([l, x, flag]) => el('span', {}, `${l} maximum: `, el('b', { text: x == null ? '—' : String(x) }), flag)));
  });
  const box = $('#advice');
  if (box && type === 'character') {
    const v = current().values, b = startingBudget(v);
    const lines = [];
    if (b) lines.push(`Starting budget: ${b.attributes} attribute increases, ${b.skills} skill increases, ${b.specialties} specialt${b.specialties === 1 ? 'y' : 'ies'}${b.promotionDie ? `, Promotion ${b.promotionDie}${b.replicant ? ' − 1' : ''}` : ''}, Chinyen modifier ${b.chinyen >= 0 ? '+' : ''}${b.chinyen}.`);
    const count = (current().tables.specialties || []).filter(r => r.name).length;
    for (const w of validateBuild(v, { archetype: archetypeOf(v), specialtyCount: count })) lines.push(w);
    box.replaceChildren(...lines.map(t => el('p', { class: 'note', text: t })));
  }
}

/* ---------- rolling, with or without a pack ---------- */
function say(text) { status(text); }
function rollBtn(label, fn) { return el('button', { class: 'mini no-print', type: 'button', text: label, onclick: fn }); }
function setValue(key, value) { current().values[key] = value; touch(); render(); }
const nameOf = r => (r && r.row ? r.row.n : '');

function rollOriginBtn() {
  return rollBtn('Roll origin (D6)', () => {
    const v = current().values;
    if ((v.ruleset || 'core') !== 'rebellion') return say('Core characters choose Human or Replicant. Roll an origin only in Replicant Rebellion.');
    const o = rollOrigin(); v.origin = o; touch(); render(); say(`Origin rolled: ${ORIGINS.rebellion[o]}.`);
  });
}
function rollBandBtn() {
  return rollBtn('Roll years (D12)', () => {
    const v = current().values;
    if ((v.ruleset || 'core') !== 'core' || v.origin === 'replicant') return say('Years on the force apply to human characters in the core game; Replicants are always Rookies.');
    const b = rollBand(); v.yearsBand = b; touch(); render(); say(`Years rolled: ${BANDS[b]}.`);
  });
}
function rollArchetypeBtn() {
  return rollBtn('Roll archetype', () => {
    const v = current().values, id = archetypeTableId(v), r = rollOn(tables, id);
    if (!r) return say(`No ${id} table loaded. Import a tables file, or roll it from the book (${(v.ruleset || 'core') === 'rebellion' ? 'D10' : 'D12'}).`);
    if (!r.row) return say(`Rolled ${r.roll}; no archetype in that range.`);
    v.archetype = r.row.n; touch(); render(); say(`Rolled ${r.roll}: ${r.row.n}.`);
  });
}
function rollKitBtn(field, listKey, label) {
  return rollBtn(label, () => {
    const a = archetypeOf(current().values);
    if (!a || !a[listKey].length) return say('Pick an archetype from an imported tables file first.');
    setValue(field, pick(a[listKey])); 
  });
}
function rollPromotionBtn() {
  return rollBtn('Roll Promotion', () => { const n = rollPromotion(current().values); if (n == null) return say('Choose years on the force (or a Replicant) first.'); setValue('promotion', String(n)); });
}
function rollChinyenBtn() {
  return rollBtn('Roll Chinyen', () => {
    const v = current().values, a = archetypeOf(v);
    if (a && a.chinyenDie) v.chinyenDie = a.chinyenDie;
    const n = rollChinyen(v);
    if (n == null) return say('Set the Chinyen die (from your archetype) and the starting budget first.');
    setValue('chinyen', String(n));
  });
}
function skillCostBtn() {
  const v = current().values;
  const rows = SKILLS.map(([k, l]) => { const c = skillCost(skillLevel(v, k)); return c == null ? null : `${l} ${skillLevel(v, k)}→${LEVELS[LEVELS.indexOf(skillLevel(v, k)) - 1]}: ${c}`; }).filter(Boolean);
  return el('details', { class: 'no-print' }, el('summary', { text: `Skill increase costs (${(v.ruleset || 'core') === 'rebellion' ? 'Rebel' : 'Humanity'} Points)` }), el('p', { class: 'note', text: rows.join(' · ') || 'Every skill is at A.' }));
}

/* ---------- sheet types ---------- */
function character(grid) {
  const v = current().values, rb = (v.ruleset || 'core') === 'rebellion';
  const originChoices = Object.entries(ORIGINS[rb ? 'rebellion' : 'core']);
  if (!originChoices.some(([k]) => k === v.origin)) v.origin = 'human';
  const idFields = [
    ['name', 'Name'],
    ['ruleset', 'Rules', Object.entries(RULESETS)],
    ['origin', 'Origin', originChoices],
    ...(!rb && v.origin !== 'replicant' ? [['yearsBand', 'Years on the force', Object.entries(BANDS)]] : []),
    ['archetype', 'Archetype'],
    ['chinyenDie', 'Chinyen die'],
    ['appearance', 'Appearance', 'area'],
    ['signatureItem', 'Signature item'],
    ...(rb ? [['coverIdentity', 'Cover identity'], ['coverType', 'Cover type'], ['handler', 'Handler'], ['hideout', 'Hideout']] : [['keyMemory', 'Key memory', 'area'], ['keyRelationship', 'Key relationship', 'area']])
  ];
  const id = section('Identity', idFields, v, { wide: true, opts: f => (f[0] === 'archetype' ? { list: 'dl-archetypes' } : f[0] === 'ruleset' ? { rerender: true } : f[0] === 'origin' || f[0] === 'yearsBand' ? { rerender: true } : {}) });
  id.append(el('div', { class: 'row actions no-print' }, rb ? rollOriginBtn() : rollBandBtn(), rollArchetypeBtn(), rollKitBtn('name', 'name', 'Random name'), rollKitBtn('appearance', 'appearance', 'Random appearance'), rollPromotionBtn(), rollChinyenBtn()));
  const attrs = section('Attributes', attributeFields, v);
  attrs.append(panel(v, 'character'));
  const pointFields = rb
    ? [['rebelPoints', 'Rebel Points', 'number'], ['coverPoints', 'Cover Points', 'number'], ['coverStatus', 'Cover Status', COVER_STATUS], ['chinyen', 'Chinyen', 'number']]
    : [['promotion', 'Promotion Points', 'number'], ['humanity', 'Humanity Points', 'number'], ['chinyen', 'Chinyen', 'number'], ['baselineFails', 'Baseline failures (0–3)', 'number']];
  if (rb) pointFields.push(['baselineFails', 'Baseline failures (0–3)', 'number']);
  grid.append(id, attrs, section('Skills', skillFields, v),
    section('Taken', [['damageTaken', 'Damage taken', 'number'], ['stressTaken', 'Stress taken', 'number'], ['conditions', 'Conditions and injuries', 'area']], v),
    section('Points', pointFields, v, { opts: f => (f[0] === 'baselineFails' ? { min: 0, max: 3 } : { min: 0 }) }),
    table('specialties', TABLE_SETS.character.specialties), table('gear', TABLE_SETS.character.gear),
    el('section', { class: 'section wide no-print' }, el('h3', { text: 'Build advice' }), el('div', { id: 'advice' }), skillCostBtn()),
    section('Notes', [['notes', 'Notes', 'area']], v, { wide: true }));
}
function spinner(grid) {
  const v = current().values;
  grid.append(section('Spinner', spinnerFields, v, { wide: true }), section('Notes', [['notes', 'Notes', 'area']], v, { wide: true }));
}
function npcEntries(grid) {
  const s = current();
  grid.append(section('Cast of characters', [['name', 'Collection name'], ['notes', 'Notes', 'area']], s.values, { wide: true }));
  s.entries.forEach((obj, i) => {
    const sec = el('section', { class: 'section repeat-card' }, el('h3', { text: `NPC ${String(i + 1).padStart(2, '0')}` }));
    sec.append(el('div', { class: 'fields' }, npcFields.map(f => control(obj, f, `entry${i}`, {}))));
    sec.append(el('div', { class: 'fields' }, [...attributeFields, ...skillFields.filter(f => ['force', 'handToHand', 'firearms', 'stealth', 'observation', 'manipulation', 'insight'].includes(f[0]))].map(f => control(obj, f, `entry${i}`, {}))));
    sec.append(panel(obj, 'npc'));
    if (obj.cid && CAMPAIGN) {
      const e = CAMPAIGN.get('npc', obj.cid);
      sec.append(el('div', { class: 'campaign-link no-print' }, el('span', { class: 'campaign-chip', text: 'Campaign' }), el('span', { class: 'campaign-name', text: (e && e.name) || 'shared' }),
        el('button', { class: 'mini', text: 'Unlink', onclick: () => { delete obj.cid; touch(); render(); status('Unlinked here. The campaign keeps its own copy.'); } })));
    }
    sec.append(el('button', { class: 'mini actions no-print', text: 'Remove NPC', onclick: () => { s.entries.splice(i, 1); touch(); render(); } }));
    grid.append(sec);
  });
  grid.append(el('button', { class: 'btn no-print', text: 'Add NPC', onclick: () => { if (s.entries.length >= 100) return status('Maximum 100 entries per sheet.'); s.entries.push({}); touch(); render(); } }));
}

/* ---------- datalists and tables status ---------- */
function fillLists() {
  const rs = type === 'character' ? current().values.ruleset || 'core' : 'core';
  let d = document.getElementById('dl-archetypes');
  if (!d) { d = el('datalist', { id: 'dl-archetypes' }); document.body.append(d); }
  d.replaceChildren(...archetypeNames(tables, rs).map(v => el('option', { value: v })));
}
function updateDataStatus() {
  const n = tables ? tables.archetypes.core.length + tables.archetypes.rebellion.length : 0;
  $('#data-status').textContent = tables
    ? `${tables.name} · ${n} archetypes · ${Object.keys(tables.rolls).length} tables. Kept in this browser only.`
    : 'No tables file loaded. Every sheet works without one; archetype, names and gear are free text.';
  $('#clear-tables').disabled = !tables;
}

/* ---------- the campaign ---------- */
const CAMPAIGN = window.BrCampaign || null;
const seen = new Map();
const isRepeat = () => type === 'npc';
const kind = () => KIND[type];
const TABLES_OF = { character: ['specialties', 'gear'], npc: [], spinner: [] };
const skipKeys = new Set(['cid', 'updated']);
function flat(obj) { const out = {}; for (const [k, v] of Object.entries(obj)) if (!skipKeys.has(k) && (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean')) out[k] = v; return out; }
function entityFor(obj, sheetType = type) {
  const data = flat(obj), sheet = current();
  if (!isRepeat()) for (const k of TABLES_OF[sheetType] || []) data[k] = structuredClone((sheet.tables[k] || []).filter(r => Object.values(r).some(x => x !== '' && x != null)));
  return { id: obj.cid, name: obj.name || undefined, source: 'sheets', data, refs: { sheetId: sheet.id } };
}
function pushObj(obj) { if (!CAMPAIGN || !obj || !obj.cid) return; const e = CAMPAIGN.upsert(kind(), entityFor(obj)); if (e) seen.set(e.id, e.updated); }
function pushSheet() { if (!CAMPAIGN) return; if (isRepeat()) current().entries.forEach(o => o.cid && pushObj(o)); else if (current().values.cid) pushObj(current().values); }
const blank = obj => !Object.entries(obj).some(([k, v]) => k !== 'cid' && v !== '' && v != null);
function shareSheet() {
  if (!CAMPAIGN) return status('The campaign store did not load. Reload the page and try again.');
  const s = current(); let n = 0, one = '';
  if (isRepeat()) s.entries.forEach(o => { if (blank(o)) return; if (!o.cid) o.cid = CAMPAIGN.makeId('npc'); pushObj(o); n++; one = o.name || ''; });
  else { if (!s.values.cid) s.values.cid = CAMPAIGN.makeId(kind()); pushObj(s.values); n = 1; one = title(s); }
  touch(); render();
  status(n ? `Shared ${n === 1 ? `“${one}”` : `${n} entries from “${title(s)}”`} with the campaign.` : 'Give the sheet a name first. There is nothing to share yet.');
}
function fromEntity(e) {
  const o = { cid: e.id };
  for (const [k, v] of Object.entries(e.data || {})) if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') o[k] = v;
  if (!o.name && e.name) o.name = e.name;
  return o;
}
function applyTables(sheet, e) { for (const k of TABLES_OF[sheet.type] || []) if (Array.isArray(e.data[k])) sheet.tables[k] = structuredClone(e.data[k]); }
function importEntity(id) {
  if (!CAMPAIGN) return status('The campaign store did not load. Reload the page and try again.');
  const e = CAMPAIGN.get(kind(), id);
  if (!e) return status('That entry is no longer in the campaign.');
  const s = current();
  if (isRepeat()) {
    const o = fromEntity(e), spot = s.entries.find(blank);
    if (spot) Object.assign(spot, o); else { if (s.entries.length >= 100) return status('Maximum 100 entries per sheet.'); s.entries.push(o); }
  } else {
    const next = newSheet(type); next.values = { ...next.values, ...fromEntity(e) }; applyTables(next, e);
    sheets.push(next); active = next.id;
  }
  persist(); render(); status(`Imported “${e.name || 'the entry'}” from the campaign. It stays linked.`);
}
function receive(db) {
  if (!CAMPAIGN) return;
  let dirty = null;
  for (const [id, e] of Object.entries((db.entities && db.entities[kind()]) || {})) {
    if (e.writer === CAMPAIGN.WRITER || seen.get(id) === e.updated) continue;
    seen.set(id, e.updated);
    const list = isRepeat() ? current().entries : current().values.cid ? [current().values] : [];
    const obj = list.find(o => o.cid === id);
    if (!obj) continue;
    let changed = false;
    for (const [k, v] of Object.entries(e.data || {})) { if (typeof v !== 'string' && typeof v !== 'number' && typeof v !== 'boolean') continue; if (obj[k] !== v) { obj[k] = v; changed = true; } }
    if (!isRepeat()) for (const k of TABLES_OF[type] || []) if (Array.isArray(e.data[k]) && e.data[k].length && JSON.stringify(current().tables[k] || []) !== JSON.stringify(e.data[k])) { current().tables[k] = structuredClone(e.data[k]); changed = true; }
    if (changed) dirty = e;
  }
  if (dirty) { current().updated = new Date().toISOString(); persist(); render(); status(`Updated from the campaign: ${dirty.name || 'a linked entry'}.`); }
}
function updateCampaign() {
  const box = $('#campaign');
  if (!CAMPAIGN) { box.hidden = true; return; }
  box.hidden = false;
  const linked = isRepeat() ? current().entries.filter(o => o.cid) : current().values.cid ? [current().values] : [];
  const here = CAMPAIGN.all(kind()), pool = here.filter(e => !linked.some(o => o.cid === e.id));
  $('#campaign-pick').replaceChildren(el('option', { value: '', text: pool.length ? `${here.length} in the campaign` : 'Nothing shared yet' }), ...pool.map(e => el('option', { value: e.id, text: `${e.name || 'Unnamed'} · ${e.source}` })));
  $('#campaign-pick').disabled = !pool.length; $('#campaign-import').disabled = !pool.length; $('#campaign-unlink').disabled = !linked.length;
  $('#campaign-share').textContent = linked.length ? 'Update the campaign' : isRepeat() ? 'Share these entries' : 'Share this sheet';
  const total = CAMPAIGN.count(CAMPAIGN.read());
  $('#campaign-status').textContent = linked.length ? `${linked.length} linked here · ${total} in the campaign.` : total ? `Nothing from this sheet is shared yet · ${total} in the campaign.` : 'The campaign is empty. Share a sheet to start it.';
}

/* ---------- render ---------- */
function render() {
  const s = current(); type = s.type; panels.clear();
  document.documentElement.dataset.ruleset = type === 'character' ? s.values.ruleset || 'core' : 'core';
  $('#types').replaceChildren(...Object.entries(TYPES).map(([t, name]) => el('button', { class: 'btn quiet', 'aria-current': String(t === type), text: name, onclick: () => switchType(t) })));
  updateLibrary();
  const grid = el('div', { class: 'sheet-grid' }), ed = $('#editor');
  ed.dataset.sheetType = type;
  ed.replaceChildren(el('div', { class: 'sheet-title' }, el('div', {}, el('div', { class: 'eyebrow', text: 'Blade Runner RPG' }), el('h2', { id: 'sheet-heading', text: title(s) })), el('div', { class: 'seal', 'aria-hidden': 'true' }, el('span', { text: '◈' }))), grid);
  ({ character, spinner, npc: npcEntries })[type](grid);
  updatePanels(); updateDataStatus(); updateCampaign(); fillLists();
  requestAnimationFrame(() => document.querySelectorAll('textarea').forEach(grow));
}

/* ---------- files ---------- */
function download(name, x) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(x, null, 2)], { type: 'application/json' })), a = el('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const backup = list => ({ format: FORMAT, saved: new Date().toISOString(), sheets: list });
function readFile(callback) {
  const input = $('#file'); input.value = '';
  input.onchange = async () => {
    const f = input.files[0]; if (!f) return;
    if (f.size > 5 * 1024 * 1024) return status('Choose a JSON file smaller than 5 MB.');
    try { callback(JSON.parse(await f.text())); } catch (e) { status(e.message || 'Could not read that JSON file.'); }
  };
  input.click();
}
$('#new').onclick = () => { const s = newSheet(type); sheets.push(s); active = s.id; persist(); render(); };
$('#duplicate').onclick = () => { const s = structuredClone(current()); s.id = crypto.randomUUID(); delete s.values.cid; s.entries.forEach(o => delete o.cid); s.values.name = title(s) + ' (copy)'; sheets.push(s); active = s.id; persist(); render(); };
$('#library').onchange = e => { active = e.target.value; persist(); render(); };
$('#export').onclick = () => download('br-sheet.json', backup([current()]));
$('#backup').onclick = () => download('br-archive.json', backup(sheets));
$('#restore').onclick = () => readFile(x => {
  const imported = validateArchive(x);
  if (sheets.length + imported.length > 500) throw Error('Maximum 500 sheets per archive.');
  imported.forEach(s => { delete s.values.cid; s.entries.forEach(o => delete o.cid); });
  sheets.push(...imported); active = imported[0].id; type = imported[0].type; persist(); render(); status(`Imported ${imported.length} sheet${imported.length === 1 ? '' : 's'}. Existing sheets kept.`);
});
$('#delete').onclick = () => $('#confirm').showModal();
$('#confirm').addEventListener('close', () => {
  if ($('#confirm').returnValue !== 'delete') return;
  sheets = sheets.filter(s => s.id !== active);
  let next = sheets.find(s => s.type === type);
  if (!next) { next = newSheet(type); sheets.push(next); }
  active = next.id; persist(); render();
});
$('#print').onclick = () => { document.querySelectorAll('textarea').forEach(grow); window.print(); };
$('#import-tables').onclick = () => readFile(x => {
  const next = validateTables(x);
  try { localStorage.setItem(DATAKEY, JSON.stringify(next)); } catch { throw Error('Could not save the tables. Browser storage is unavailable or full.'); }
  tables = next; render(); status('Tables imported in this browser. Nothing was uploaded.');
});
$('#clear-tables').onclick = () => { try { localStorage.removeItem(DATAKEY); } catch { /* storage blocked */ } tables = null; render(); status('Tables removed from this browser.'); };
$('#template').onclick = () => download('br-sheets-tables-template.json', {
  format: TABLES_FORMAT, name: 'My tables',
  tables: { 'archetype.core.human': { dice: 'D12', rows: [{ lo: 1, hi: 12, n: 'Sample archetype' }] } },
  archetypes: { core: { 'Sample archetype': { keyAttribute: 'Strength', keySkills: ['Force', 'Stamina'], chinyenDie: 'D6', tables: { specialty: [{ lo: 1, hi: 1, n: 'Sample specialty' }], appearance: [{ lo: 1, hi: 1, n: 'Sample appearance' }], name: [{ lo: 1, hi: 1, n: 'Sample name' }] } } }, rebellion: {} }
});

try { const t = localStorage.getItem(DATAKEY); if (t) tables = validateTables(JSON.parse(t)); } catch { tables = null; }
if (CAMPAIGN) {
  $('#campaign-share').onclick = shareSheet;
  $('#campaign-import').onclick = () => { const id = $('#campaign-pick').value; if (!id) return status('Choose something from the campaign first.'); importEntity(id); };
  $('#campaign-unlink').onclick = () => {
    const linked = isRepeat() ? current().entries.filter(o => o.cid) : current().values.cid ? [current().values] : [];
    if (!linked.length) return status('Nothing on this sheet is linked to the campaign.');
    linked.forEach(o => delete o.cid); touch(); render(); status('Unlinked here. The campaign keeps its own copies.');
  };
  $('#campaign-backup').onclick = () => download('br-campaign.json', CAMPAIGN.exportAll());
  CAMPAIGN.subscribe(receive);
}
render();
if (startupError) status(startupError); else persist();
if (CAMPAIGN) receive(CAMPAIGN.read());
