import {
  FORMAT, DATA_FORMAT, SHIFTS_PER_DAY, COVER_STATUS, CARD_TYPES, RELATIONS, CARD_W, CARD_H, HEAT_MAX,
  newCase, addCard, removeCard, addLink, removeLink, cardById, edge, gridLayout, loose, unfound,
  dayOf, shiftOfDay, shiftsLeft, overdue, downtimeDue, advanceShift, takeDowntime, raiseHeat, setCover, degradeCover, log,
  summary, sanitiseCase, validateArchive, validateData, heatInfo, clampHeat
} from './model.js';

const $ = s => document.querySelector(s);
const KEY = 'br-case-v1', DATAKEY = 'br-case-data-v1';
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
const SVGNS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}) => { const n = document.createElementNS(SVGNS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };

let cases = [], active, data = null, linking = null, startupError = '', loadFailed = false, saveWarning = '';
try {
  const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (saved) { cases = validateArchive({ format: FORMAT, cases: saved.cases }); active = saved.active; }
} catch { startupError = 'The saved cases could not be read. Export your current work before reloading; the browser data has been left untouched.'; loadFailed = true; }
if (!cases.length) cases = [newCase()];
if (!cases.some(c => c.id === active)) active = cases[0].id;
const cur = () => cases.find(c => c.id === active);
const title = c => c.name || 'Untitled case';
function status(s) { $('#save-status').textContent = [s, saveWarning].filter(Boolean).join(' '); }
function persist() {
  if (loadFailed) return status(startupError);
  try { localStorage.setItem(KEY, JSON.stringify({ cases, active })); saveWarning = ''; status('Saved in this browser.'); }
  catch { saveWarning = 'Changes are not saved: browser storage is unavailable or full. Export a backup now.'; status(''); }
}
function touch() { cur().updated = new Date().toISOString(); persist(); pushCase(); }

/* ---------- the campaign ---------- */
const CAMPAIGN = window.BrCampaign || null;
function pushCase() {
  const c = cur(); if (!CAMPAIGN || !c.cid) return;
  CAMPAIGN.upsert('case', { id: c.cid, name: c.name || undefined, source: 'case', data: { ruleset: c.ruleset, shift: c.shift, deadline: c.deadline == null ? '' : c.deadline, heat: c.heat, coverStatus: c.coverStatus, cards: c.cards.length, summary: c.summary.slice(0, 500) }, refs: { caseId: c.id } });
}
function shareCase() {
  const c = cur(); if (!CAMPAIGN) return status('The campaign store did not load.');
  if (!c.cid) c.cid = CAMPAIGN.makeId('case');
  pushCase(); persist(); renderSide();
  for (const k of c.cards) if (k.ref) CAMPAIGN.link({ kind: 'case', id: c.cid }, k.ref, 'involves');
  status(`Shared “${title(c)}” with the campaign.`);
}
const PICK_KINDS = { character: 'suspect', npc: 'suspect', location: 'location', clue: 'clue', 'vk-test': 'evidence' };
function addFromCampaign() {
  const v = $('#campaign-pick').value; if (!v) return status('Choose something from the campaign first.');
  const [kind, id] = v.split('|'), e = CAMPAIGN.get(kind, id); if (!e) return status('That entry is no longer in the campaign.');
  const c = cur(), k = addCard(c, PICK_KINDS[kind] || 'clue', ...slot(c));
  if (!k) return status('Maximum 150 cards per case.');
  k.title = e.name || 'Unnamed'; k.ref = { kind, id };
  if (c.cid) CAMPAIGN.link({ kind: 'case', id: c.cid }, k.ref, 'involves');
  touch(); renderBoard();
}

/* Next free spot on a loose grid, so new cards never land on top of each other. */
const slot = c => { const i = c.cards.length; return [30 + (i % 5) * (CARD_W + 30), 30 + Math.floor(i / 5) * (CARD_H + 110)]; };

/* ---------- board ---------- */
const board = () => $('#board');
function renderBoard() {
  const c = cur(), canvas = el('div', { class: 'canvas' });
  const lines = svg('svg', { class: 'links', width: 3200, height: 2000, 'aria-hidden': 'true' });
  for (const l of c.links) {
    const a = cardById(c, l.from), b = cardById(c, l.to); if (!a || !b) continue;
    const e = edge(a, b), g = svg('g', { class: 'link' });
    g.append(svg('line', { x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2 }));
    const t = svg('text', { x: (e.x1 + e.x2) / 2, y: (e.y1 + e.y2) / 2 - 4, 'text-anchor': 'middle' }); t.textContent = l.rel; g.append(t);
    lines.append(g);
  }
  canvas.append(lines, ...c.cards.map(card));
  board().replaceChildren(canvas);
  renderList();
}
function card(k) {
  const c = cur();
  const n = el('article', { class: `card-pin ${k.type}${linking === k.id ? ' linking' : ''}${k.found ? ' found' : ''}`, style: `left:${k.x}px;top:${k.y}px;width:${CARD_W}px`, 'data-id': k.id });
  const head = el('header', { class: 'pin-head' }, el('span', { class: 'chip', text: CARD_TYPES[k.type] }), k.ref ? el('span', { class: 'chip pub', text: 'Campaign' }) : null);
  const titleIn = el('input', { type: 'text', value: k.title, 'aria-label': 'Card title', placeholder: 'Title' });
  titleIn.addEventListener('input', () => { k.title = titleIn.value; touch(); renderList(); redrawLinks(); });
  const notes = el('textarea', { 'aria-label': 'Card notes', rows: 2, placeholder: 'Notes' }); notes.value = k.notes;
  notes.addEventListener('input', () => { k.notes = notes.value; touch(); });
  const typeSel = el('select', { 'aria-label': 'Card type' }, Object.entries(CARD_TYPES).map(([v, l]) => el('option', { value: v, text: l }))); typeSel.value = k.type;
  typeSel.addEventListener('change', () => { k.type = typeSel.value; touch(); renderBoard(); });
  const found = el('input', { type: 'checkbox', 'aria-label': 'Found' }); found.checked = k.found;
  found.addEventListener('change', () => { k.found = found.checked; touch(); renderBoard(); });
  const relSel = () => $('#rel').value;
  const linkBtn = el('button', { class: 'mini', type: 'button', text: linking === k.id ? 'Cancel' : linking ? 'Link here' : 'Link', onclick: () => {
    if (!linking) linking = k.id;
    else if (linking === k.id) linking = null;
    else { const ok = addLink(c, linking, k.id, relSel()); status(ok ? 'Linked.' : 'Those cards are already linked.'); linking = null; touch(); }
    renderBoard();
  } });
  const del = el('button', { class: 'mini', type: 'button', text: '×', 'aria-label': 'Delete card', onclick: () => { removeCard(c, k.id); if (linking === k.id) linking = null; touch(); renderBoard(); } });
  n.append(head, titleIn, notes, el('div', { class: 'pin-foot' }, el('label', { class: 'check' }, found, 'Found'), typeSel, linkBtn, del));
  /* drag by the header */
  head.addEventListener('pointerdown', ev => {
    ev.preventDefault(); head.setPointerCapture(ev.pointerId);
    const sx = ev.clientX, sy = ev.clientY, ox = k.x, oy = k.y;
    const move = e => { k.x = Math.max(0, Math.min(3000, ox + e.clientX - sx)); k.y = Math.max(0, Math.min(1900, oy + e.clientY - sy)); n.style.left = k.x + 'px'; n.style.top = k.y + 'px'; redrawLinks(); };
    const up = () => { head.removeEventListener('pointermove', move); head.removeEventListener('pointerup', up); touch(); };
    head.addEventListener('pointermove', move); head.addEventListener('pointerup', up);
  });
  return n;
}
function redrawLinks() {
  const c = cur(), lines = board().querySelector('.links'); if (!lines) return;
  lines.replaceChildren(...c.links.map(l => {
    const a = cardById(c, l.from), b = cardById(c, l.to); if (!a || !b) return null;
    const e = edge(a, b), g = svg('g', { class: 'link' });
    g.append(svg('line', { x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2 }));
    const t = svg('text', { x: (e.x1 + e.x2) / 2, y: (e.y1 + e.y2) / 2 - 4, 'text-anchor': 'middle' }); t.textContent = l.rel; g.append(t);
    return g;
  }).filter(Boolean));
}
/* A list of links with remove buttons, so connections are reachable without a pointer. */
function renderList() {
  const c = cur(), box = $('#link-list');
  box.replaceChildren(...(c.links.length ? c.links.map(l => el('div', { class: 'row link-row' }, el('span', { class: 'small', text: `${(cardById(c, l.from) || {}).title || 'Untitled'} ${l.rel} ${(cardById(c, l.to) || {}).title || 'Untitled'}` }), el('button', { class: 'mini', text: '×', 'aria-label': 'Remove link', onclick: () => { removeLink(c, l.from, l.to); touch(); renderBoard(); } }))) : [el('p', { class: 'note', text: 'No links yet. Use Link on one card, then Link here on another.' })]));
  const lo = loose(c).length, un = unfound(c);
  $('#board-status').textContent = `${c.cards.length} cards · ${c.links.length} links · ${lo} unlinked · ${un} clue${un === 1 ? '' : 's'} not found`;
}

/* ---------- side panels ---------- */
function renderSide() {
  const c = cur(), rb = c.ruleset === 'rebellion';
  $('#case-name').value = c.name; $('#case-ruleset').value = c.ruleset; $('#case-summary').value = c.summary;
  $('#deadline').value = c.deadline == null ? '' : c.deadline;
  const left = shiftsLeft(c);
  $('#clock').textContent = `Day ${dayOf(c)} · Shift ${shiftOfDay(c)} of ${SHIFTS_PER_DAY} · total ${c.shift}`;
  const flags = [];
  if (downtimeDue(c)) flags.push(`${c.investigationShifts} Shifts of investigation: Downtime is due.`);
  if (overdue(c)) flags.push('The deadline has passed.'); else if (left != null) flags.push(`${left} Shift${left === 1 ? '' : 's'} to the deadline.`);
  $('#clock-flags').replaceChildren(...flags.map(t => el('p', { class: 'note', text: t })));
  $('#downtime').disabled = !c.investigationShifts;
  $('#rebel').hidden = !rb;
  if (rb) {
    $('#heat').replaceChildren(...Array.from({ length: HEAT_MAX }, (_, i) => el('button', { type: 'button', class: 'sbox', 'aria-pressed': String(i + 1 <= c.heat), 'aria-label': `Heat ${i + 1}`, text: String(i + 1), onclick: () => { c.heat = i + 1; log(c, `Heat set to ${c.heat}`); touch(); renderSide(); } })));
    const h = heatInfo(data, c.heat);
    $('#heat-info').textContent = h ? `${h.activity} ${h.effect}` : data ? '' : 'Import a data file to see what each Heat level does.';
    $('#cover').value = c.coverStatus;
    const cs = data && data.coverStatus.find(x => x.n === c.coverStatus);
    $('#cover-info').textContent = cs ? cs.effect : '';
    $('#crimes').replaceChildren(el('option', { value: '', text: data && data.heatIncrease.length ? 'Raise Heat for…' : 'Raise Heat by…' }), ...(data && data.heatIncrease.length ? data.heatIncrease.map((h, i) => el('option', { value: i, text: `+${h.amount}: ${h.crimes.slice(0, 60)}` })) : [0, 1, 2, 3, 4].map(n => el('option', { value: 'n' + n, text: `+${n}` }))));
  }
  $('#log').replaceChildren(...c.log.slice(0, 40).map(e => el('li', { text: e.text })));
  $('#library').replaceChildren(...cases.map(x => el('option', { value: x.id, text: title(x) }))); $('#library').value = active;
  $('#data-status').textContent = data ? `${data.name} · ${data.heat.length} Heat levels. Kept in this browser only.` : 'No data file loaded. The board and the clock work without one.';
  $('#clear-data').disabled = !data;
  fillCampaign();
}
function fillCampaign() {
  const box = $('#campaign'); if (!CAMPAIGN) { box.hidden = true; return; }
  const items = Object.keys(PICK_KINDS).flatMap(k => CAMPAIGN.all(k).map(e => ({ k, e })));
  $('#campaign-pick').replaceChildren(el('option', { value: '', text: items.length ? `${items.length} in the campaign` : 'Nothing shared yet' }), ...items.map(({ k, e }) => el('option', { value: `${k}|${e.id}`, text: `${e.name || 'Unnamed'} · ${k}` })));
  $('#campaign-pick').disabled = !items.length; $('#campaign-add').disabled = !items.length;
  $('#campaign-share').textContent = cur().cid ? 'Update the campaign' : 'Share this case';
}
function render() { renderSide(); renderBoard(); }

/* ---------- wiring ---------- */
const bind = (sel, key, post) => $(sel).addEventListener('input', e => { const c = cur(); c[key] = e.target.value; touch(); if (post) post(); });
bind('#case-name', 'name', () => { $('#library').selectedOptions[0].textContent = title(cur()); });
bind('#case-summary', 'summary');
$('#case-ruleset').addEventListener('change', e => { cur().ruleset = e.target.value; touch(); renderSide(); });
$('#deadline').addEventListener('input', e => { const c = cur(), v = e.target.value; c.deadline = v === '' ? null : Math.max(0, Math.trunc(Number(v)) || 0); touch(); renderSide(); });
$('#set-deadline-days').onclick = () => { const c = cur(), d = Number($('#deadline-days').value); if (!Number.isFinite(d) || d <= 0) return status('Enter a number of days.'); c.deadline = c.shift + Math.trunc(d) * SHIFTS_PER_DAY; log(c, `Deadline set: ${Math.trunc(d)} days`); touch(); renderSide(); };
$('#advance').onclick = () => { advanceShift(cur(), { investigation: $('#investigation').checked, note: $('#shift-note').value.trim() }); $('#shift-note').value = ''; touch(); renderSide(); };
$('#downtime').onclick = () => { takeDowntime(cur()); touch(); renderSide(); };
$('#cover').addEventListener('change', e => { setCover(cur(), e.target.value); touch(); renderSide(); });
$('#cover-degrade').onclick = () => { degradeCover(cur()); touch(); renderSide(); };
$('#crimes').addEventListener('change', e => {
  const v = e.target.value; if (v === '') return;
  const amt = v.startsWith('n') ? Number(v.slice(1)) : data.heatIncrease[Number(v)].amount;
  raiseHeat(cur(), amt, v.startsWith('n') ? '' : data.heatIncrease[Number(v)].crimes.slice(0, 60)); touch(); renderSide();
});
$('#add-card').onclick = () => { const c = cur(), k = addCard(c, $('#new-type').value, ...slot(c)); if (!k) return status('Maximum 150 cards per case.'); touch(); renderBoard(); };
$('#tidy').onclick = () => { gridLayout(cur()); touch(); renderBoard(); };
$('#new').onclick = () => { const c = newCase(); cases.push(c); active = c.id; persist(); render(); };
$('#duplicate').onclick = () => { const c = structuredClone(cur()); c.id = crypto.randomUUID(); delete c.cid; c.name = title(cur()) + ' (copy)'; cases.push(c); active = c.id; persist(); render(); };
$('#library').onchange = e => { active = e.target.value; linking = null; persist(); render(); };
$('#delete').onclick = () => $('#confirm').showModal();
$('#confirm').addEventListener('close', () => {
  if ($('#confirm').returnValue !== 'delete') return;
  cases = cases.filter(c => c.id !== active); if (!cases.length) cases.push(newCase());
  active = cases[0].id; persist(); render();
});
function download(name, x, mime = 'application/json') {
  const url = URL.createObjectURL(new Blob([typeof x === 'string' ? x : JSON.stringify(x, null, 2)], { type: mime })), a = el('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const backup = list => ({ format: FORMAT, saved: new Date().toISOString(), cases: list });
function readFile(cb) {
  const input = $('#file'); input.value = '';
  input.onchange = async () => { const f = input.files[0]; if (!f) return; if (f.size > 5 * 1024 * 1024) return status('Choose a JSON file smaller than 5 MB.'); try { cb(JSON.parse(await f.text())); } catch (e) { status(e.message || 'Could not read that JSON file.'); } };
  input.click();
}
$('#export').onclick = () => download('br-case.json', backup([cur()]));
$('#backup').onclick = () => download('br-cases.json', backup(cases));
$('#restore').onclick = () => readFile(x => {
  const list = validateArchive(x); if (cases.length + list.length > 100) throw Error('Maximum 100 cases.');
  list.forEach(c => { c.id = crypto.randomUUID(); delete c.cid; });
  cases.push(...list); active = list[0].id; persist(); render(); status(`Imported ${list.length} case${list.length === 1 ? '' : 's'}.`);
});
$('#summary').onclick = () => { $('#summary-text').textContent = summary(cur()); $('#summary-dialog').showModal(); };
$('#summary-download').onclick = () => download('br-case-summary.txt', summary(cur()), 'text/plain');
$('#print').onclick = () => { $('#print-summary').textContent = summary(cur()); window.print(); };
$('#import-data').onclick = () => readFile(x => {
  const next = validateData(x);
  try { localStorage.setItem(DATAKEY, JSON.stringify(next)); } catch { throw Error('Could not save the data file. Browser storage is unavailable or full.'); }
  data = next; renderSide(); status('Data file imported in this browser. Nothing was uploaded.');
});
$('#clear-data').onclick = () => { try { localStorage.removeItem(DATAKEY); } catch { /* blocked */ } data = null; renderSide(); status('Data file removed.'); };
$('#template').onclick = () => download('br-case-data-template.json', { format: DATA_FORMAT, name: 'My data', heat: [{ level: 1, activity: 'Sample activity', effect: 'Sample effect' }], heatIncrease: [{ increase: '+1', crimes: 'Sample crime' }], coverStatus: [{ status: 'Secure', description: 'Sample description' }] });
$('#rel').replaceChildren(...RELATIONS.map(r => el('option', { value: r, text: r })));
$('#new-type').replaceChildren(...Object.entries(CARD_TYPES).map(([v, l]) => el('option', { value: v, text: l })));
if (CAMPAIGN) { $('#campaign-share').onclick = shareCase; $('#campaign-add').onclick = addFromCampaign; $('#campaign-backup').onclick = () => download('br-campaign.json', CAMPAIGN.exportAll()); CAMPAIGN.subscribe(() => fillCampaign()); }
try { const t = localStorage.getItem(DATAKEY); if (t) data = validateData(JSON.parse(t)); } catch { data = null; }
render();
if (startupError) status(startupError); else persist();
