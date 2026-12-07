import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, statSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';

/* The rulebook's contents must never be committed here, and never published.
 *
 * The page owns the machinery — dice, ranges, counts, thresholds, table ids — and a
 * data file owns the words. That data file is transcribed from Jonathan's own copy
 * of the book, lives in the private blade-runner-rpg repository, and is imported in
 * the browser. Add to BOOK_FORMATS when a tool gains a data file.
 */
const root = new URL('..', import.meta.url).pathname;

const BOOK_FORMATS = [
  'br-sheets-tables',
  'br-case-data',
  'br-vk-data',
  'br-screen-data',
];

/* A file whose name says it is invented, or is a worked example. Both are written
 * by hand and carry nothing from a book, so a book format in them is fine. */
const isExempt = f => {
  const name = f.split('/').pop();
  return name === 'sample.json' || name.endsWith('.sample.json');
};

/* A `*-template.json` is the empty skeleton people fill in from their own books:
 * table ids, dice and roll ranges, which belong on the page, and no words. It has
 * to declare a real format so the tools accept it, so it cannot simply be refused
 * for that — but it is checked rather than trusted. Being named a template is not
 * enough; every row must be blank.
 *
 * The exception is a table whose text is the page's own arithmetic rather than
 * anything printed. Each allowed table names the shape its rows must match, so
 * prose cannot hide in one. None are allowed yet.
 */
const TEMPLATE_MACHINERY = {};

const isTemplate = f => f.split('/').pop().endsWith('-template.json');

/* Returns the rows that carry text they should not. */
function templateLeaks(parsed) {
  const leaks = [];
  for (const [id, table] of Object.entries(parsed.tables || {})) {
    const allowed = TEMPLATE_MACHINERY[id];
    for (const [i, row] of (table.rows || []).entries()) {
      const text = ['n', 'd'].map(k => (typeof row[k] === 'string' ? row[k].trim() : '')).filter(Boolean);
      if (!text.length) continue;
      if (allowed && allowed(row)) continue;
      leaks.push(`${id} row ${i + 1}: ${JSON.stringify(text.join(' / ')).slice(0, 70)}`);
    }
  }
  return leaks;
}

function trackedJson(dir) {
  try {
    return execFileSync('git', ['ls-files', '-z', '--', dir], { cwd: root, encoding: 'utf8' })
      .split('\0').filter(f => f.endsWith('.json'));
  } catch {
    const out = [];
    const walk = d => {
      for (const n of readdirSync(join(root, d))) {
        const p = join(d, n);
        statSync(join(root, p)).isDirectory() ? walk(p) : n.endsWith('.json') && out.push(p);
      }
    };
    walk(dir);
    return out;
  }
}

function declaredFormat(path) {
  let text;
  try { text = readFileSync(join(root, path), 'utf8'); } catch { return null; }
  try {
    const x = JSON.parse(text);
    if (x && typeof x === 'object' && typeof x.format === 'string') return x.format;
  } catch { /* fall through to the text check */ }
  const m = text.match(/"format"\s*:\s*"([^"]+)"/);
  return m ? m[1] : null;
}

test('no tracked file declares a book-derived data format', () => {
  const offenders = [];
  for (const dir of ['tools', 'tests']) {
    for (const f of trackedJson(dir)) {
      if (isExempt(f) || isTemplate(f)) continue;
      const format = declaredFormat(f);
      if (format && BOOK_FORMATS.some(p => format.startsWith(p + '/'))) offenders.push(`${f} (${format})`);
    }
  }
  assert.deepEqual(offenders, [], `Rulebook data must not be committed. Move it to the private blade-runner-rpg repository and import it in the browser: ${offenders.join(', ')}`);
});

test('every committed template is actually blank', () => {
  const templates = ['tools', 'tests'].flatMap(d => trackedJson(d)).filter(isTemplate);
  if (!templates.length) return; // br-data/ lands in M5; until then there is nothing to check
  for (const f of templates) {
    const parsed = JSON.parse(readFileSync(join(root, f), 'utf8'));
    const leaks = templateLeaks(parsed);
    assert.deepEqual(leaks, [],
      `${f} is meant to be an empty skeleton, but these rows carry text. Blank them, or add the table to `
      + `TEMPLATE_MACHINERY if the text really is the page's own arithmetic:\n  ${leaks.join('\n  ')}`);
  }
});

test('no tracked file is named as private data', () => {
  const offenders = [];
  for (const dir of ['tools', 'tests']) {
    for (const f of trackedJson(dir)) if (f.includes('.private.')) offenders.push(f);
  }
  assert.deepEqual(offenders, [], `Private data must not be committed: ${offenders.join(', ')}`);
});

test('.gitignore keeps private data files out of the repo', () => {
  const lines = readFileSync(join(root, '.gitignore'), 'utf8').split('\n').map(l => l.trim());
  assert.ok(lines.includes('*.private.json'), '.gitignore must ignore *.private.json');
  assert.ok(lines.includes('/private/'), '.gitignore must ignore /private/');
});

test('the sample packs say they are invented', () => {
  for (const dir of ['tools', 'tests']) {
    for (const f of trackedJson(dir)) {
      if (!isExempt(f)) continue;
      const text = readFileSync(join(root, f), 'utf8');
      assert.match(text, /invented|sample|example|placeholder/i, `${f}: a sample should say in the file that it is made up`);
    }
  }
});
