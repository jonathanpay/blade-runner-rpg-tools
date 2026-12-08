import {
  FORMAT, COVER_STATUS, SHIFTS_PER_DAY, TABLE, hookTable, MAX_OPS, newOp, buildOp, rerollHook, fillHookText, rowText, themeLabel, bandLabel,
  operationEvent, coverEvent, downtimeEvent, nextShift, takeDowntime, raiseHeat, setCover, coverStep, addCrew, removeCrew, log, dayOf, shiftOfDay, downtimeDue,
  summary, entityData, sanitiseOp, validateArchive
} from './model.js';
import { validateData as validateScreen } from '../br-screen/model.js';
import { validateData as validateCase, heatInfo, clampHeat } from '../br-case/model.js';

const $ = s => document.querySelector(s);
const KEY = 'br-op-v1';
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
const CAMPAIGN = window.BrCampaign || null;

let coverTarget = '', ops = [], active, words = null, caseWords = null, last = null, startupError = '', loadFailed = false, saveWarning = '';
try {
  const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (saved) { ops = validateArchive({ format: FORMAT, ops: saved.ops }); active = saved.active; }
} catch { startupError = 'The saved operations could not be read. Back them up before reloading; the browser data has been left untouched.'; loadFailed = true; }
try { const t = localStorage.getItem('br-screen-data-v1'); if (t) words = validateScreen(JSON.parse(t)); } catch { words = null; }
try { const t = localStorage.getItem('br-case-data-v1'); if (t) caseWords = validateCase(JSON.parse(t)); } catch { caseWords = null; }
if (!ops.length) ops = [newOp()];
if (!ops.some(o => o.id === active)) active = ops[0].id;
const cur = () => ops.find(o => o.id === active);
const title = o => o.name || 'Untitled operation';

function status(s) { $('#save-status').textContent = [s, saveWarning].filter(Boolean).join(' '); }
function persist() {
  if (loadFailed) return status(startupError);
  try { localStorage.setItem(KEY, JSON.stringify({ ops, active })); saveWarning = ''; status('Saved in this browser.'); }
  catch { saveWarning = 'Changes are not saved: browser storage is unavailable or full. Back up now.'; status(''); }
}
function touch() { cur().updated = new Date().toISOString(); persist(); pushOp(); }

/* ---------- the campaign ---------- */
function pushOp() {
  const o = cur(); if (!CAMPAIGN || !o.cid) return;
  CAMPAIGN.upsert('case', { id: o.cid, name: o.name || undefined, source: 'op', data: entityData(o), refs: { opId: o.id } });
}
function share() {
  const o = cur(); if (!CAMPAIGN) return status('The campaign store did not load.');
  if (!o.cid) o.cid = CAMPAIGN.makeId('case');
  pushOp(); for (const m of o.crew) CAMPAIGN.link({ kind: 'case', id: o.cid }, { kind: m.kind, id: m.id }, 'involves');
  persist(); renderSide(); status(`Shared “${title(o)}” with the campaign.`);
}
const crewEntity = m => (CAMPAIGN ? CAMPAIGN.get(m.kind, m.id) : null);
const coverOf = m => { const e = crewEntity(m); return e && COVER_STATUS.includes(e.data.coverStatus) ? e.data.coverStatus : null; };
function setCrewCover(m, status_) {
  const e = crewEntity(m); if (!e) return false;
  CAMPAIGN.upsert(m.kind, { id: m.id, name: e.name, source: e.source, data: { ...e.data, coverStatus: status_ } }); return true;
}

/* ---------- words ---------- */
const hookWords = h => h.text || rowText(words, hookTable(h.theme), h.roll);
const tableNote = id => `Roll on ${id} in your book.`;
function result(kind, roll, tableId, extra = '') {
  const text = rowText(words, tableId, roll);
  last = { kind, roll, text: text || tableNote(tableId), extra }; renderRun();
}

/* ---------- set-up ---------- */
function renderSetup() {
  const o = cur(), box = $('#setup');
  if (!o.themes.length && !o.activation) { box.replaceChildren(el('p', { class: 'note', text: 'Roll the set-up to choose a theme, a hook for each theme and how the crew is activated.' })); return; }
  const act = o.activation && el('div', { class: 'hook' },
    el('div', { class: 'hook-head' }, el('span', { class: 'chip hot', text: `Activation D10 → ${o.activation.roll}` }), el('b', { text: bandLabel(o.activation.band) })),
    el('p', { class: 'small', text: rowText(words, TABLE.activation, o.activation.roll) || tableNote(TABLE.activation) }));
  const themes = o.themes.length && el('div', { class: 'row' }, el('span', { class: 'chip', text: `Theme D6 → ${o.themeRoll}` }), ...o.themes.map(t => el('span', { class: 'chip pub', text: themeLabel(words, t) })),
    o.themes.length > 1 ? el('span', { class: 'small muted', text: 'combined' }) : null);
  const hooks = o.hooks.map(h => {
    const ta = el('textarea', { 'aria-label': `Hook, ${themeLabel(words, h.theme)}`, placeholder: rowText(words, hookTable(h.theme), h.roll) ? '' : tableNote(hookTable(h.theme)) });
    ta.value = h.text; ta.oninput = () => { h.text = ta.value; touch(); renderSummary(); };
    return el('div', { class: 'hook' }, el('div', { class: 'hook-head' }, el('span', { class: 'chip', text: `${themeLabel(words, h.theme)} · D8 → ${h.roll}` }),
      el('button', { class: 'mini', text: 'Reroll', onclick: () => { rerollHook(o, h.theme); fillHookText(o, words); touch(); renderAll(); } })), ta);
  });
  box.replaceChildren(...[themes, ...hooks, act].filter(Boolean));
}
function doBuild(parts) { const o = cur(); buildOp(o, parts); fillHookText(o, words); touch(); renderAll(); }

/* ---------- running ---------- */
function renderRun() {
  const o = cur(), box = $('#run'), info = caseWords && heatInfo(caseWords, o.heat);
  const crimes = caseWords ? caseWords.heatIncrease : [];
  const countsDt = el('input', { type: 'checkbox', id: 'dt', checked: true }), covTarget = el('select', { 'aria-label': 'Cover Event target' },
    el('option', { value: '', text: 'Crew (shared Cover)' }), ...o.crew.map((m, i) => el('option', { value: String(i), text: m.name || m.id })));
  covTarget.value = o.crew[Number(coverTarget)] ? coverTarget : ''; covTarget.onchange = () => { coverTarget = covTarget.value; };
  const out = [
    el('p', { class: 'clock', text: `Day ${dayOf(o)} · Shift ${shiftOfDay(o)} of ${SHIFTS_PER_DAY}` }),
    el('div', { class: 'heat-meter', role: 'group', 'aria-label': 'Heat' }, ...Array.from({ length: 6 }, (_, i) => el('button', { type: 'button', class: 'sbox', 'aria-pressed': String(i + 1 <= o.heat), 'aria-label': `Heat ${i + 1}`, text: String(i + 1), onclick: () => { o.heat = clampHeat(i + 1); log(o, `Heat set to ${o.heat}`); touch(); renderAll(); } }))),
    info ? el('p', { class: 'small', text: `${info.activity ? info.activity + ' ' : ''}${info.effect}`.trim() }) : el('p', { class: 'note', text: 'Heat 1 to 6. It falls one step each Shift and never goes above 6. Your Case File data file adds what each level means.' }),
    el('div', { class: 'row' }, el('span', { class: 'small', text: 'Crime raises Heat by' }), ...[1, 2, 3, 4].map(n => el('button', { class: 'mini', text: `+${n}`, onclick: () => { raiseHeat(o, n, 'Crime'); touch(); renderAll(); } }))),
    ...(crimes.length ? [el('details', {}, el('summary', { text: 'Heat increase table' }), ...crimes.map(c => el('p', { class: 'small', text: `+${c.amount}: ${c.crimes}` })))] : []),
    el('div', { class: 'btn-row' },
      el('button', { class: 'btn primary', text: 'A Shift passes', onclick: () => {
        const newDay = nextShift(o, { investigation: countsDt.checked }); fillHookText(o, words);
        last = newDay ? { kind: 'New day', roll: '', text: 'Each character spends a Shift maintaining Cover, or it drops one step.', extra: '' } : null;
        touch(); renderAll(); } }),
      el('label', { class: 'check' }, countsDt, 'counts towards Downtime')),
    downtimeDue(o) ? el('p', { class: 'result', text: `${o.investigationShifts} investigation Shifts. Downtime is due.` }) : null,
    el('div', { class: 'btn-row' }, el('button', { class: 'btn', text: 'Take Downtime', onclick: () => { takeDowntime(o); touch(); renderAll(); } })),
    el('h3', { text: 'Events' }),
    el('div', { class: 'btn-row' },
      el('button', { class: 'btn', text: 'Operation Event (D6)', onclick: () => { const r = operationEvent(o); last = null; touch(); result('Operation Event', r.roll, TABLE.opEvent, r.heat ? 'Heat +1 applied.' : ''); renderAll(); } }),
      el('button', { class: 'btn', text: 'Downtime, home (D10)', onclick: () => { const r = downtimeEvent(o, 'home'); touch(); result('Downtime, home', r.roll, TABLE.home); renderLog(); } }),
      el('button', { class: 'btn', text: 'Downtime, street (D10)', onclick: () => { const r = downtimeEvent(o, 'street'); touch(); result('Downtime, street', r.roll, TABLE.street); renderLog(); } })),
    el('div', { class: 'btn-row' }, covTarget, el('button', { class: 'btn', text: 'Cover Event (D8)', onclick: () => {
      const r = coverEvent(o); let extra = '';
      if (r.degrade) {
        const m = covTarget.value === '' ? null : o.crew[Number(covTarget.value)];
        if (m && coverOf(m)) { setCrewCover(m, coverStep(coverOf(m), 1)); extra = `${m.name || m.id}: Cover drops one step.`; }
        else { setCover(o, coverStep(o.coverStatus, 1)); extra = `Cover drops one step (${o.coverStatus}).`; }
      }
      touch(); result('Cover Event', r.roll, TABLE.coverEvent, extra); renderAll(); } })),
    last ? el('div', { class: 'result', role: 'status' }, el('b', { text: `${last.kind}${last.roll !== '' ? ` → ${last.roll}` : ''}` }), el('p', { class: 'small', text: [last.text, last.extra].filter(Boolean).join(' ') })) : null
  ].filter(Boolean);
  box.replaceChildren(...out);
}

/* ---------- crew and Cover ---------- */
function renderCrew() {
  const o = cur(), box = $('#crew');
  const body = [el('p', { class: 'small', text: `Shared Cover: ${o.coverStatus}` }),
    el('div', { class: 'row' }, el('button', { class: 'mini', text: 'Better', onclick: () => { setCover(o, coverStep(o.coverStatus, -1)); touch(); renderAll(); } }), el('button', { class: 'mini', text: 'Worse', onclick: () => { setCover(o, coverStep(o.coverStatus, 1)); touch(); renderAll(); } }))];
  if (!CAMPAIGN) { box.replaceChildren(...body, el('p', { class: 'note', text: 'The campaign store did not load, so individual characters cannot be listed.' })); return; }
  const pool = [...CAMPAIGN.all('character')].filter(e => !o.crew.some(m => m.kind === 'character' && m.id === e.id));
  const pick = el('select', { 'aria-label': 'Add a character' }, el('option', { value: '', text: pool.length ? 'Add a character…' : CAMPAIGN.all('character').length ? 'Everyone is on the crew' : 'No characters in the campaign' }), ...pool.map(e => el('option', { value: e.id, text: `${e.name || 'Unnamed'}${e.data.ruleset === 'rebellion' ? '' : ' (core)'}` })));
  pick.onchange = () => { const e = CAMPAIGN.get('character', pick.value); if (e && addCrew(o, { kind: 'character', id: e.id }, e.name)) { touch(); renderAll(); } };
  body.push(el('h3', { text: 'Crew' }), pick);
  o.crew.forEach((m, i) => {
    const c = coverOf(m);
    body.push(el('div', { class: 'crew-row' }, el('span', { text: m.name || m.id }),
      c ? el('span', { class: `cover-pill${COVER_STATUS.indexOf(c) >= 3 ? ' bad' : ''}`, text: c }) : el('span', { class: 'small muted', text: 'not found or no Cover on the sheet' }),
      el('span', { class: 'row' },
        c ? el('button', { class: 'mini', 'aria-label': `Better Cover for ${m.name}`, text: '↑', onclick: () => { setCrewCover(m, coverStep(c, -1)); log(o, `${m.name || m.id}: Cover → ${coverStep(c, -1)}`); touch(); renderAll(); } }) : null,
        c ? el('button', { class: 'mini', 'aria-label': `Worse Cover for ${m.name}`, text: '↓', onclick: () => { setCrewCover(m, coverStep(c, 1)); log(o, `${m.name || m.id}: Cover → ${coverStep(c, 1)}`); touch(); renderAll(); } }) : null,
        el('button', { class: 'mini', 'aria-label': `Remove ${m.name}`, text: '✕', onclick: () => { removeCrew(o, i); touch(); renderAll(); } }))));
  });
  box.replaceChildren(...body);
}

function renderLog() { $('#log').replaceChildren(...cur().log.slice(0, 80).map(e => el('li', { text: e.text }))); }
function renderSummary() { $('#summary').value = summary(cur(), { theme: t => themeLabel(words, t) }); }
function renderSide() {
  const sel = $('#ops'); sel.replaceChildren(...ops.map(o => el('option', { value: o.id, text: title(o), selected: o.id === active })));
  $('#campaign-status').textContent = !CAMPAIGN ? 'The campaign store did not load.' : cur().cid ? 'Shared. Heat and Cover changes follow into the campaign.' : 'Not shared yet.';
  $('#data-status').textContent = `${words ? `Table Screen data: ${Object.keys(words.tables).length} tables.` : 'No Table Screen data file.'} ${caseWords ? 'Case File data: loaded.' : 'No Case File data file.'}`;
  $('#delete').disabled = ops.length < 2;
}
function renderAll() { const o = cur(); $('#name').value = o.name; $('#notes').value = o.notes; renderSide(); renderSetup(); renderRun(); renderCrew(); renderLog(); renderSummary(); }

/* ---------- wiring ---------- */
function download(name, x) { const url = URL.createObjectURL(new Blob([JSON.stringify(x, null, 2)], { type: 'application/json' })), a = el('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
function readFile(cb) { const input = $('#file'); input.value = ''; input.onchange = async () => { const f = input.files[0]; if (!f) return; if (f.size > 5 * 1024 * 1024) return status('Choose a JSON file smaller than 5 MB.'); try { cb(JSON.parse(await f.text())); } catch (e) { status(e.message || 'That file could not be read.'); } }; input.click(); }
$('#ops').onchange = e => { active = e.target.value; last = null; coverTarget = ''; persist(); renderAll(); };
$('#new').onclick = () => { if (ops.length >= MAX_OPS) return status(`Maximum ${MAX_OPS} operations.`); const o = newOp(); ops.push(o); active = o.id; last = null; coverTarget = ''; persist(); renderAll(); };
$('#delete').onclick = () => { if (ops.length < 2 || !confirm(`Delete “${title(cur())}”? This cannot be undone.`)) return; ops = ops.filter(o => o.id !== active); active = ops[0].id; persist(); renderAll(); };
$('#name').oninput = e => { cur().name = e.target.value; touch(); renderSide(); };
$('#notes').oninput = e => { cur().notes = e.target.value; touch(); renderSummary(); };
$('#roll-all').onclick = () => doBuild({});
$('#roll-theme').onclick = () => doBuild({ theme: true, hooks: true, activation: false });
$('#roll-act').onclick = () => doBuild({ theme: false, hooks: false, activation: true });
$('#share').onclick = share;
$('#copy').onclick = async () => { try { await navigator.clipboard.writeText($('#summary').value); status('Summary copied.'); } catch { $('#summary').select(); status('Select and copy the summary.'); } };
$('#export').onclick = () => download('br-operations.json', { format: FORMAT, saved: new Date().toISOString(), ops });
$('#restore').onclick = () => readFile(x => { const back = validateArchive(x); for (const o of back) { const i = ops.findIndex(p => p.id === o.id); if (i >= 0) ops[i] = o; else if (ops.length < MAX_OPS) ops.push(o); } if (ops.length > 1 && !cur().name && !cur().themes.length && !cur().log.length) ops = ops.filter(o => o.id !== active); active = back[0].id; persist(); renderAll(); status(`Restored ${back.length} operation${back.length === 1 ? '' : 's'}.`); });
if (CAMPAIGN) CAMPAIGN.subscribe(() => { renderCrew(); renderSide(); }); else $('#campaign').hidden = true;
renderAll(); if (startupError) status(startupError); else persist();
