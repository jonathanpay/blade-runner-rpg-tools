import {
  FORMAT, DATA_FORMAT, HEAT_MIN, HEAT_MAX,
  validateData, groups, coverage, rollTable, flatten, balance, addEntry, canSpend, clampHeat, heatAfterShift, emptyState, sanitiseState, logLine
} from './model.js';

const $ = s => document.querySelector(s);
const KEY = 'br-screen-v1', DATAKEY = 'br-screen-data-v1';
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
const DICE = window.BrDice, CAMPAIGN = window.BrCampaign || null;
const LEVELS = ['A', 'B', 'C', 'D'];
const ATTR_KINDS = [['strength', 'Strength'], ['agility', 'Agility'], ['intelligence', 'Intelligence'], ['empathy', 'Empathy'], ['vehicle', 'Vehicle (Driving)']];

let state = emptyState(), data = null, startupError = '', loadFailed = false, saveWarning = '', last = null, ledgerKey = '';
const rollOpts = { attribute: 'C', skill: 'C', kind: 'strength', advantage: 0, disadvantage: 0, help: '', replicant: false, passive: false };
try { const s = localStorage.getItem(KEY); if (s) state = sanitiseState(JSON.parse(s)); }
catch { startupError = 'The saved screen could not be read. The browser data has been left untouched.'; loadFailed = true; }
try { const t = localStorage.getItem(DATAKEY); if (t) data = validateData(JSON.parse(t)); } catch { data = null; }

function status(s) { $('#save-status').textContent = [s, saveWarning].filter(Boolean).join(' '); }
function persist() {
  if (loadFailed) return status(startupError);
  try { localStorage.setItem(KEY, JSON.stringify(state)); saveWarning = ''; status('Saved in this browser.'); }
  catch { saveWarning = 'Changes are not saved: browser storage is unavailable or full.'; status(''); }
}
const say = text => { logLine(state, text); persist(); renderLog(); };

/* ---------- the dice tray ---------- */
const sel = (value, items, label, onchange) => {
  const s = el('select', { 'aria-label': label }, items.map(([v, l]) => el('option', { value: v, text: l })));
  s.value = value; s.addEventListener('change', () => onchange(s.value)); return el('label', { class: 'field' }, el('span', { text: label }), s);
};
const nin = (value, label, onchange) => { const i = el('input', { type: 'number', min: 0, max: 3, 'aria-label': label }); i.value = value; i.addEventListener('input', () => onchange(Math.max(0, Math.min(3, Math.trunc(Number(i.value)) || 0)))); return el('label', { class: 'field' }, el('span', { text: label }), i); };
const diceView = r => el('div', { class: 'dice' }, r.dice.map(d => el('span', { class: 'die' + (d.face >= 10 ? ' crit' : d.face >= 6 ? ' hit' : d.face === 1 ? ' one' : ''), text: String(d.face), title: `D${d.sides}` })), el('b', { class: 'data', text: ` ${r.successes} success${r.successes === 1 ? '' : 'es'}${r.critical ? ' · critical' : ''}${r.modifier > 0 ? ' · advantage' : r.modifier < 0 ? ' · disadvantage' : ''}` }));
function describe(r) { return `${r.dice.map(d => `D${d.sides}:${d.face}`).join(' ')} → ${r.successes} success${r.successes === 1 ? '' : 'es'}${r.pushes ? ` (pushed ${r.pushes}×)` : ''}`; }
function doRoll() {
  const o = rollOpts;
  last = DICE.roll({ attribute: o.attribute, skill: o.skill, advantage: o.advantage, disadvantage: o.disadvantage, help: o.help || undefined });
  say(`Roll ${o.attribute}/${o.skill}: ${describe(last)}`); renderTray();
}
function doPush() {
  const o = rollOpts, p = DICE.push(last, { attribute: o.kind, replicant: o.replicant, passive: o.passive });
  if (!p.ok) return status(p.reason === 'passive' ? 'A passive roll cannot be pushed.' : 'No pushes left on this roll.');
  last = p.result;
  const c = p.cost; const word = c.type === 'unspecified' ? 'the table decides the type' : c.type;
  say(`Push: ${describe(last)}. Cost: ${c.amount} (${word}).`); status(`Pushed. Cost: ${c.amount} — ${word}. A Replicant always takes stress.`); renderTray();
}
function renderTray() {
  const o = rollOpts, box = $('#tray');
  const info = DICE ? el('p', { class: 'note', text: `Chance of at least one success: ${Math.round(DICE.chanceOfSuccess(DICE.buildPool({ attribute: o.attribute, skill: o.skill, advantage: o.advantage, disadvantage: o.disadvantage, help: o.help || undefined }).dice) * 100)}%.` }) : null;
  box.replaceChildren(
    el('div', { class: 'fields' }, sel(o.attribute, LEVELS.map(l => [l, l]), 'Attribute', v => { o.attribute = v; renderTray(); }), sel(o.skill, LEVELS.map(l => [l, l]), 'Skill', v => { o.skill = v; renderTray(); }),
      nin(o.advantage, 'Advantages', v => { o.advantage = v; renderTray(); }), nin(o.disadvantage, 'Disadvantages', v => { o.disadvantage = v; renderTray(); }),
      sel(o.help, [['', 'No help'], ...LEVELS.map(l => [l, `Helper ${l}`])], 'Help', v => { o.help = v; renderTray(); }), sel(o.kind, ATTR_KINDS, 'Attribute rolled (for push cost)', v => { o.kind = v; })),
    el('div', { class: 'row actions' },
      el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: o.replicant, onchange: e => { o.replicant = e.target.checked; } }), ' Replicant (two pushes, stress)'),
      el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: o.passive, onchange: e => { o.passive = e.target.checked; } }), ' Passive (no push)')),
    info,
    el('div', { class: 'row actions' }, el('button', { class: 'btn primary', text: 'Roll', onclick: doRoll }), el('button', { class: 'btn quiet', text: 'Push', disabled: !last, onclick: doPush }),
      ...[6, 8, 10, 12].map(n => el('button', { class: 'mini', text: `D${n}`, onclick: () => { const f = DICE.rollDie(n); say(`D${n}: ${f}`); status(`D${n}: ${f}`); } }))),
    last ? diceView(last) : el('p', { class: 'note', text: 'Rating A is a D12, B a D10, C a D8, D a D6. A 6 is a success, a 10 or more two.' }));
}

/* ---------- generators ---------- */
function renderGen() {
  const box = $('#gen'), g = data ? groups(data) : {};
  if (!data) { box.replaceChildren(el('p', { class: 'note', text: 'Import a data file to get the Case, Operation, Downtime and Cover generators. The page rolls the dice and follows the chains; the words are your own file.' })); return; }
  const flat = Object.entries(g).flatMap(([group, items]) => items.map(i => ({ ...i, group })));
  const s = el('select', { 'aria-label': 'Table' }, Object.entries(g).map(([group, items]) => el('optgroup', { label: group }, items.map(i => el('option', { value: i.id, text: `${i.title} (${data.tables[i.id].dice})` })))));
  const out = el('div', { id: 'gen-out', class: 'gen-out' });
  const bad = flat.filter(i => !coverage(data.tables[i.id]).ok).length;
  box.replaceChildren(el('div', { class: 'row actions' }, el('label', { class: 'field' }, el('span', { text: 'Table' }), s), el('button', { class: 'btn primary', text: 'Roll', onclick: () => {
    const r = rollTable(data, s.value); if (!r) return; out.replaceChildren(...flatten(r).map((t, i) => el('p', { class: i ? 'sub-result' : 'result', text: t })));
    say('Table: ' + flatten(r).join(' → ')); out._text = flatten(r).join('\n');
  } }), el('button', { class: 'mini', text: 'Pin result', onclick: () => { if (!out._text) return status('Roll something first.'); state.pins.unshift({ text: out._text }); state.pins.length = Math.min(state.pins.length, 40); persist(); renderPins(); } })), out,
    bad ? el('p', { class: 'note', text: `${bad} table${bad === 1 ? '' : 's'} in the data file do not cover every roll. A roll on a gap shows “no row”.` }) : null);
}
function renderPins() {
  $('#pins').replaceChildren(...(state.pins.length ? state.pins.map((p, i) => el('div', { class: 'pin' }, el('span', { class: 'small', text: p.text }), el('button', { class: 'mini', text: '×', 'aria-label': 'Remove pin', onclick: () => { state.pins.splice(i, 1); persist(); renderPins(); } }))) : [el('p', { class: 'note', text: 'Pinned results stay here for the session.' })]));
}

/* ---------- Chinyen ledger ---------- */
const people = () => (CAMPAIGN ? CAMPAIGN.all('character') : []);
function renderLedger() {
  const box = $('#ledger'), list = people();
  const pick = el('select', { 'aria-label': 'Ledger for' }, el('option', { value: '', text: list.length ? 'Choose a character…' : 'Nothing shared from Sheets yet' }), ...list.map(e => el('option', { value: `character|${e.id}`, text: e.name || 'Unnamed' })), el('option', { value: 'adhoc|table', text: 'Table purse (no character)' }));
  pick.value = ledgerKey;
  pick.addEventListener('change', () => {
    ledgerKey = pick.value;
    if (ledgerKey && !state.ledgers[ledgerKey]) {
      const e = ledgerKey.startsWith('character|') && CAMPAIGN.get('character', ledgerKey.slice(10));
      state.ledgers[ledgerKey] = { name: e ? e.name || '' : 'Table purse', entries: [] };
      if (e && Number(e.data.chinyen)) addEntry(state.ledgers[ledgerKey].entries, Number(e.data.chinyen), 'Starting balance from the sheet');
      persist();
    }
    renderLedger();
  });
  const L = ledgerKey && state.ledgers[ledgerKey];
  const body = [el('label', { class: 'field' }, el('span', { text: 'Ledger' }), pick)];
  if (L) {
    const amt = el('input', { type: 'number', 'aria-label': 'Amount', placeholder: '±' }), note = el('input', { type: 'text', 'aria-label': 'Note', placeholder: 'What for' });
    body.push(el('p', { class: 'verdict data', text: `${balance(L.entries)} Chinyen` }),
      el('div', { class: 'row actions' }, amt, note, el('button', { class: 'btn primary', text: 'Add', onclick: () => {
        const n = Math.trunc(Number(amt.value)); if (!n) return status('Enter an amount.');
        if (n < 0 && !canSpend(L.entries, n)) status('That is more than the balance. Entered anyway; check the cost.');
        addEntry(L.entries, n, note.value); persist(); renderLedger();
      } })),
      el('div', { class: 'ledger-list' }, L.entries.slice(0, 30).map(e => el('div', { class: 'small' }, `${e.amount > 0 ? '+' : ''}${e.amount} · ${e.note || '—'} · ${new Date(e.t).toLocaleDateString('en-GB')}`))),
      el('div', { class: 'row actions' },
        ledgerKey.startsWith('character|') && CAMPAIGN ? el('button', { class: 'mini', text: 'Write balance to the sheet', onclick: () => {
          const id = ledgerKey.slice(10), e = CAMPAIGN.get('character', id); if (!e) return status('That character is no longer in the campaign.');
          CAMPAIGN.upsert('character', { id, name: e.name, source: e.source, data: { ...e.data, chinyen: String(balance(L.entries)) } }); status('Balance written to the character in the campaign.');
        } }) : null,
        el('button', { class: 'mini', text: 'Clear ledger', onclick: () => { delete state.ledgers[ledgerKey]; ledgerKey = ''; persist(); renderLedger(); } })));
  } else body.push(el('p', { class: 'note', text: 'Pick a character to keep a running Chinyen balance. It starts from the sheet’s figure.' }));
  box.replaceChildren(...body);
}

/* ---------- Heat, log, reference ---------- */
function renderHeat() {
  $('#heat').replaceChildren(...Array.from({ length: HEAT_MAX }, (_, i) => el('button', { type: 'button', class: 'sbox', 'aria-pressed': String(i + 1 <= state.heat), 'aria-label': `Heat ${i + 1}`, text: String(i + 1), onclick: () => { state.heat = i + 1; say(`Heat set to ${state.heat}`); renderHeat(); } })));
}
function renderLog() {
  $('#log').replaceChildren(...state.log.slice(0, 60).map(e => el('li', { text: e.text })));
}
function renderRef() {
  const box = $('#ref');
  box.replaceChildren(...(data && data.reference.length ? data.reference.map(r => el('details', {}, el('summary', { text: r.title || 'Note' }), el('p', { class: 'small', text: r.text }))) : [el('p', { class: 'note', text: 'Your own quick-reference notes appear here when your data file has them.' })]));
}
function renderData() {
  $('#data-status').textContent = data ? `${data.name} · ${Object.keys(data.tables).length} tables · ${data.reference.length} notes. Kept in this browser only.` : 'No data file loaded. The dice tray, ledger and Heat work without one.';
  $('#clear-data').disabled = !data;
}
function render() { renderTray(); renderGen(); renderPins(); renderLedger(); renderHeat(); renderLog(); renderRef(); renderData(); }

/* ---------- wiring ---------- */
function download(name, x) { const url = URL.createObjectURL(new Blob([JSON.stringify(x, null, 2)], { type: 'application/json' })), a = el('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
function readFile(cb) { const input = $('#file'); input.value = ''; input.onchange = async () => { const f = input.files[0]; if (!f) return; if (f.size > 5 * 1024 * 1024) return status('Choose a JSON file smaller than 5 MB.'); try { cb(JSON.parse(await f.text())); } catch (e) { status(e.message || 'Could not read that JSON file.'); } }; input.click(); }
$('#heat-fall').onclick = () => { state.heat = heatAfterShift(state.heat); say(`Shift passes: Heat ${state.heat}`); renderHeat(); };
$('#clear-log').onclick = () => { state.log = []; persist(); renderLog(); };
$('#export').onclick = () => download('br-screen.json', { format: FORMAT, saved: new Date().toISOString(), state });
$('#restore').onclick = () => readFile(x => { if (!x || x.format !== FORMAT) throw Error('Choose a Table screen backup.'); state = sanitiseState(x.state); persist(); render(); status('Backup restored.'); });
$('#import-data').onclick = () => readFile(x => { const next = validateData(x); try { localStorage.setItem(DATAKEY, JSON.stringify(next)); } catch { throw Error('Could not save the data file. Browser storage is unavailable or full.'); } data = next; render(); status('Data file imported in this browser. Nothing was uploaded.'); });
$('#clear-data').onclick = () => { try { localStorage.removeItem(DATAKEY); } catch { /* blocked */ } data = null; render(); status('Data file removed.'); };
$('#template').onclick = () => download('br-screen-data-template.json', { format: DATA_FORMAT, name: 'My data', tables: { 'sample.theme': { title: 'Sample theme', group: 'Sample', dice: 'D6', rows: [{ lo: 1, hi: 3, n: 'Sample result', then: 'sample.detail' }, { lo: 4, hi: 6, n: 'Another result' }] }, 'sample.detail': { title: 'Sample detail', group: 'Sample', dice: 'D6', rows: [{ lo: 1, hi: 6, n: 'Sample detail' }] } }, reference: [{ title: 'Sample note', text: 'Your own reminder.' }] });
if (!DICE) status('The dice module did not load. Reload the page.');
if (CAMPAIGN) CAMPAIGN.subscribe(() => renderLedger()); else $('#campaign-note').hidden = true;
render(); if (startupError) status(startupError); else persist();
