import {
  FORMAT, DATA_FORMAT, MODES, BASELINE_STEPS, MAX_FAILS,
  newTest, resolve, advisories, describeEffects, baselineDue, sanitiseTest, validateArchive, entityData, validateData, outcomeText
} from './model.js';

const $ = s => document.querySelector(s);
const KEY = 'br-vk-v1', DATAKEY = 'br-vk-data-v1';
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

let tests = [], test = newTest('vk'), data = null, rollState = { tester: null, subject: null }, startupError = '', loadFailed = false, saveWarning = '';
const opts = { tester: { attribute: 'C', skill: 'D', advantage: 0, disadvantage: 0, replicant: false }, subject: { attribute: 'C', skill: 'D', advantage: 0, disadvantage: 0 } };
try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s) tests = validateArchive({ format: FORMAT, tests: s.tests }); }
catch { startupError = 'The saved tests could not be read. Export your current work before reloading; the browser data has been left untouched.'; loadFailed = true; }
try { const t = localStorage.getItem(DATAKEY); if (t) data = validateData(JSON.parse(t)); } catch { data = null; }

function status(s) { $('#save-status').textContent = [s, saveWarning].filter(Boolean).join(' '); }
function persist() {
  if (loadFailed) return status(startupError);
  try { localStorage.setItem(KEY, JSON.stringify({ tests })); saveWarning = ''; status('Saved in this browser.'); }
  catch { saveWarning = 'Changes are not saved: browser storage is unavailable or full. Export a backup now.'; status(''); }
}
const lvl = (sel, value, label, onchange) => {
  const s = el('select', { 'aria-label': label }, LEVELS.map(l => el('option', { value: l, text: l }))); s.value = value;
  s.addEventListener('change', () => onchange(s.value)); return el('label', { class: 'field' }, el('span', { text: label }), s);
};
const num = (value, label, onchange, max = 3) => {
  const i = el('input', { type: 'number', min: 0, max, 'aria-label': label }); i.value = value;
  i.addEventListener('input', () => onchange(Math.max(0, Math.min(max, Math.trunc(Number(i.value)) || 0)))); return el('label', { class: 'field' }, el('span', { text: label }), i);
};
const diceView = r => el('div', { class: 'dice' }, r.dice.map(d => el('span', { class: 'die' + (d.face >= 10 ? ' crit' : d.face >= 6 ? ' hit' : d.face === 1 ? ' one' : ''), text: `${d.face}`, title: `D${d.sides}` })), el('b', { class: 'data', text: ` ${r.successes} success${r.successes === 1 ? '' : 'es'}` }));

/* ---------- campaign people ---------- */
const people = () => (CAMPAIGN ? ['character', 'npc'].flatMap(k => CAMPAIGN.all(k).map(e => ({ kind: k, e }))) : []);
const lvOf = v => (LEVELS.includes(v) ? v : null);
function picker(which) {
  const list = people(), s = el('select', { 'aria-label': `${which === 'tester' ? 'Tester' : 'Subject'} from the campaign` }, el('option', { value: '', text: list.length ? 'From the campaign…' : 'Nothing shared yet' }), ...list.map(p => el('option', { value: `${p.kind}|${p.e.id}`, text: `${p.e.name || 'Unnamed'} · ${p.kind}` })));
  s.disabled = !list.length;
  s.addEventListener('change', () => {
    if (!s.value) return; const [kind, id] = s.value.split('|'), e = CAMPAIGN.get(kind, id); if (!e) return;
    const d = e.data || {}; test[which] = { ...test[which], name: e.name || '', ref: { kind, id } };
    if (which === 'tester') { opts.tester.attribute = lvOf(d.empathy) || opts.tester.attribute; opts.tester.skill = lvOf(d.insight) || opts.tester.skill; opts.tester.replicant = d.origin === 'replicant' || d.origin === 'n8' || d.origin === 'n9' || d.replicant === true; }
    else { opts.subject.attribute = lvOf(d.empathy) || opts.subject.attribute; opts.subject.skill = lvOf(d.manipulation) || opts.subject.skill; if (test.mode === 'baseline') test.failsBefore = Math.min(MAX_FAILS, Math.max(0, Number(d.baselineFails) || 0)); test.subject.nexus9 = d.origin === 'n9'; }
    render();
  });
  return s;
}

/* ---------- rolling ---------- */
function rollTester() {
  const o = opts.tester; rollState.tester = DICE.roll({ attribute: o.attribute, skill: o.skill, advantage: o.advantage, disadvantage: o.disadvantage });
  test.testerSuccesses = rollState.tester.successes; if (test.mode === 'baseline') test.passed = rollState.tester.success; render();
}
function rollSubject() {
  const o = opts.subject; rollState.subject = DICE.roll({ attribute: o.attribute, skill: o.skill, advantage: o.advantage, disadvantage: o.disadvantage + 1 });
  test.subjectSuccesses = rollState.subject.successes; render();
}
function pushTester() {
  const p = DICE.push(rollState.tester, { attribute: 'empathy', replicant: opts.tester.replicant });
  if (!p.ok) return status(p.reason === 'limit' ? 'No pushes left on this roll.' : 'That roll cannot be pushed.');
  rollState.tester = p.result; test.testerSuccesses = p.result.successes; if (test.mode === 'baseline') test.passed = p.result.success;
  render(); status(`Pushed. Cost: ${p.cost.amount} stress (one per 1 showing).`);
}

/* ---------- render ---------- */
function render() {
  const t = test, vk = t.mode === 'vk', r = resolve(t);
  $('#mode').value = t.mode;
  const box = $('#editor');
  const setup = el('section', { class: 'section' }, el('h3', { text: 'The test' }),
    el('div', { class: 'fields' },
      field('Case', t.caseName, v => { t.caseName = v; }),
      field('Subject', t.subject.name, v => { t.subject.name = v; }), picker('subject'),
      field('Tester', t.tester.name, v => { t.tester.name = v; }), picker('tester')),
    vk ? el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: t.subject.nexus9, onchange: e => { t.subject.nexus9 = e.target.checked; render(); } }), ' Subject is a Nexus-9') : num(t.failsBefore, 'Baseline failures so far (0–3)', v => { t.failsBefore = v; renderResult(); }, MAX_FAILS));
  const testerBox = el('section', { class: 'section' }, el('h3', { text: 'Tester: Insight' }),
    el('div', { class: 'fields' }, lvl('#', opts.tester.attribute, 'Empathy', v => { opts.tester.attribute = v; }), lvl('#', opts.tester.skill, 'Insight', v => { opts.tester.skill = v; }),
      num(opts.tester.advantage, 'Advantages', v => { opts.tester.advantage = v; }), num(opts.tester.disadvantage, 'Disadvantages', v => { opts.tester.disadvantage = v; })),
    el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: opts.tester.replicant, onchange: e => { opts.tester.replicant = e.target.checked; } }), ' Tester is a Replicant (two pushes)'),
    el('div', { class: 'row actions' }, el('button', { class: 'btn primary', text: 'Roll Insight', onclick: rollTester }), el('button', { class: 'btn quiet', text: 'Push', disabled: !rollState.tester, onclick: pushTester })),
    rollState.tester ? diceView(rollState.tester) : el('p', { class: 'note', text: 'Or enter successes from your own dice:' }),
    num(t.testerSuccesses, 'Successes', v => { t.testerSuccesses = v; if (!vk) t.passed = v >= 1; renderResult(); }, 40));
  const subjectBox = vk ? el('section', { class: 'section' }, el('h3', { text: 'Subject: Manipulation, with disadvantage' }),
    el('div', { class: 'fields' }, lvl('#', opts.subject.attribute, 'Empathy', v => { opts.subject.attribute = v; }), lvl('#', opts.subject.skill, 'Manipulation', v => { opts.subject.skill = v; }),
      num(opts.subject.advantage, 'Advantages', v => { opts.subject.advantage = v; }), num(opts.subject.disadvantage, 'Other disadvantages', v => { opts.subject.disadvantage = v; })),
    el('div', { class: 'row actions' }, el('button', { class: 'btn primary', text: 'Roll Manipulation', onclick: rollSubject })),
    rollState.subject ? diceView(rollState.subject) : el('p', { class: 'note', text: 'The subject’s roll is passive and cannot be pushed. Or enter successes:' }),
    num(t.subjectSuccesses, 'Successes', v => { t.subjectSuccesses = v; renderResult(); }, 40)) : null;
  const qs = el('section', { class: 'section wide' }, el('h3', { text: 'Questions' }), questions());
  const res = el('section', { class: 'section wide', id: 'result' });
  const notes = el('section', { class: 'section wide' }, el('h3', { text: 'Notes' }), field('Notes', t.notes, v => { t.notes = v; }, true),
    el('div', { class: 'row actions' }, el('button', { class: 'btn primary', text: 'Save test', onclick: save }), el('button', { class: 'btn quiet', text: 'New test', onclick: () => { test = newTest(t.mode); rollState = { tester: null, subject: null }; render(); } })));
  box.replaceChildren(el('div', { class: 'sheet-title' }, el('div', {}, el('div', { class: 'eyebrow', text: MODES[t.mode] + ' test' }), el('h2', { text: t.subject.name || 'Untitled subject' })), el('div', { class: 'seal', 'aria-hidden': 'true' }, el('span', { text: '◉' }))),
    el('div', { class: 'sheet-grid' }, setup, testerBox, subjectBox, res, qs, notes));
  renderResult(); renderSide();
}
function field(label, value, onchange, area = false) {
  const i = area ? el('textarea', { rows: 3, 'aria-label': label }) : el('input', { type: 'text', 'aria-label': label }); i.value = value ?? '';
  i.addEventListener('input', () => onchange(i.value)); return el('label', { class: 'field' + (area ? ' long' : '') }, el('span', { text: label }), i);
}
function questions() {
  const t = test, wrap = el('div', { class: 'stack' });
  const draw = () => {
    wrap.replaceChildren(
      ...t.questions.map((q, i) => el('div', { class: 'qrow' }, el('b', { class: 'data', text: `${i + 1}.` }), field('Question', q.q, v => { q.q = v; }), field('Reading', q.note, v => { q.note = v; }), el('button', { class: 'mini', text: '×', 'aria-label': `Remove question ${i + 1}`, onclick: () => { t.questions.splice(i, 1); draw(); } }))),
      el('div', { class: 'row actions' },
        el('button', { class: 'mini', text: 'Add question', onclick: () => { if (t.questions.length >= 40) return status('Maximum 40 questions.'); t.questions.push({ q: '', note: '' }); draw(); } }),
        data && data.questions.length ? el('button', { class: 'mini', text: 'Add one from my list', onclick: () => { if (t.questions.length >= 40) return; t.questions.push({ q: data.questions[Math.floor(Math.random() * data.questions.length)], note: '' }); draw(); } }) : null),
      data && data.questions.length ? null : el('p', { class: 'note', text: 'Write your own questions and readings, or import a data file with a question list.' }));
  };
  draw(); return wrap;
}
function renderResult() {
  const t = test, r = resolve(t), box = $('#result'); if (!box) return;
  const body = [el('h3', { text: 'Result' })];
  for (const a of advisories(t)) body.push(el('p', { class: 'warn-block', text: a }));
  if (!r) body.push(el('p', { class: 'note', text: 'Roll the Insight check, or enter the successes, to see the result.' }));
  else {
    body.push(el('p', { class: 'verdict' + (t.mode === 'baseline' ? (r.passed ? ' ok' : ' bad') : r.identified ? ' ok' : ''), text: r.label }));
    const words = outcomeText(data, r.key); if (words) body.push(el('p', { class: 'note', text: words }));
    if (t.mode === 'vk') body.push(el('p', { class: 'small', text: r.identified ? `The tester wins by ${r.margin}. The subject is identified.` : 'Not conclusive. The test takes a Shift and is repeated.' }));
    else {
      body.push(el('div', { class: 'track', role: 'img', 'aria-label': `Escalation: ${r.step}` }, BASELINE_STEPS.map((s, i) => el('span', { class: 'step' + (i === r.fails ? ' on' : ''), text: s }))));
      body.push(el('p', { class: 'small', text: `Track: ${t.failsBefore} → ${r.fails}. ${describeEffects(r.effects)}${r.reset ? '. The track resets.' : ''}` }));
      if (t.subject.ref && CAMPAIGN) body.push(el('button', { class: 'btn quiet', text: 'Apply to the character sheet', onclick: () => applyToSheet(r) }));
    }
  }
  box.replaceChildren(...body);
}
function applyToSheet(r) {
  const ref = test.subject.ref, e = ref && CAMPAIGN.get(ref.kind, ref.id); if (!e) return status('That character is no longer in the campaign.');
  const d = { ...e.data, baselineFails: r.fails };
  for (const fx of r.effects) {
    if (fx.type === 'promotion') d.promotion = String((Number(d.promotion) || 0) + fx.amount);
    if (fx.type === 'humanity') d.humanity = String((Number(d.humanity) || 0) + fx.amount);
    if (fx.type === 'recalibration') d.stressTaken = '0';
  }
  CAMPAIGN.upsert(ref.kind, { id: ref.id, name: e.name, source: e.source, data: d });
  test.failsBefore = r.fails; status('Updated the character in the campaign. Reduce maximum Resolve by 1 on the sheet if this was a Recalibration.'); render();
}
function renderSide() {
  $('#history').replaceChildren(...(tests.length ? tests.map(x => el('button', { class: 'mini hist', text: `${new Date(x.date).toLocaleDateString('en-GB')} · ${MODES[x.mode]} · ${x.subject.name || 'Untitled'} · ${x.outcome || '—'}`, onclick: () => { test = structuredClone(x); rollState = { tester: null, subject: null }; render(); } })) : [el('p', { class: 'note', text: 'No saved tests yet.' })]));
  $('#data-status').textContent = data ? `${data.name} · ${data.questions.length} questions. Kept in this browser only.` : 'No data file loaded. The tool works without one.';
  $('#clear-data').disabled = !data;
  if (!CAMPAIGN) $('#campaign').hidden = true;
}
function save() {
  const t = sanitiseTest(test);
  const i = tests.findIndex(x => x.id === t.id); if (i >= 0) tests[i] = t; else tests.unshift(t);
  if (tests.length > 300) tests.length = 300;
  test = structuredClone(t);
  if (CAMPAIGN) {
    const e = CAMPAIGN.upsert('vk-test', { id: `vk-${t.id}`, name: `${MODES[t.mode]} · ${t.subject.name || 'Untitled'}`, source: 'vk', data: entityData(t), refs: t.subject.ref ? { subject: `${t.subject.ref.kind}:${t.subject.ref.id}` } : {} });
    if (e && t.subject.ref) CAMPAIGN.link({ kind: 'vk-test', id: e.id }, t.subject.ref, 'tested');
  }
  persist(); render(); status('Test saved' + (CAMPAIGN ? ' and shared with the campaign.' : '.'));
}

/* ---------- files ---------- */
function download(name, x) { const url = URL.createObjectURL(new Blob([JSON.stringify(x, null, 2)], { type: 'application/json' })), a = el('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
function readFile(cb) { const input = $('#file'); input.value = ''; input.onchange = async () => { const f = input.files[0]; if (!f) return; if (f.size > 5 * 1024 * 1024) return status('Choose a JSON file smaller than 5 MB.'); try { cb(JSON.parse(await f.text())); } catch (e) { status(e.message || 'Could not read that JSON file.'); } }; input.click(); }
$('#mode').addEventListener('change', e => { test = newTest(e.target.value); rollState = { tester: null, subject: null }; render(); });
$('#export').onclick = () => download('br-vk.json', { format: FORMAT, saved: new Date().toISOString(), tests });
$('#restore').onclick = () => readFile(x => { const list = validateArchive(x); list.forEach(t => { t.id = crypto.randomUUID().slice(0, 12); }); tests = list.concat(tests).slice(0, 300); persist(); render(); status(`Imported ${list.length} test${list.length === 1 ? '' : 's'}.`); });
$('#import-data').onclick = () => readFile(x => { const next = validateData(x); try { localStorage.setItem(DATAKEY, JSON.stringify(next)); } catch { throw Error('Could not save the data file. Browser storage is unavailable or full.'); } data = next; render(); status('Data file imported in this browser. Nothing was uploaded.'); });
$('#clear-data').onclick = () => { try { localStorage.removeItem(DATAKEY); } catch { /* blocked */ } data = null; render(); status('Data file removed.'); };
$('#template').onclick = () => download('br-vk-data-template.json', { format: DATA_FORMAT, name: 'My data', questions: ['Sample question'], outcomes: { identified: 'Sample wording', inconclusive: 'Sample wording', pass: 'Sample wording', warning: 'Sample wording', recalibration: 'Sample wording', flagged: 'Sample wording' } });
$('#print').onclick = () => window.print();
render(); if (startupError) status(startupError); else persist();
