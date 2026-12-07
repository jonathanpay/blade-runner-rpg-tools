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
 * enough; every string in it must be blank, apart from the page's own machinery.
 */
const isTemplate = f => f.split('/').pop().endsWith('-template.json');

/* Machinery a template may carry as text: the format string, the dice a table uses, the
 * ids a row chains to, and the Cover Status names the page itself defines. Anything else
 * that holds a string must be empty, wherever it sits in the file, so a combined template
 * with a section per tool cannot hide words in one. */
const MACHINERY_KEYS = new Set(['format', 'dice', 'then', 'status']);

/* Returns the places that carry text they should not. */
function templateLeaks(parsed) {
  const leaks = [];
  const walk = (x, path) => {
    if (typeof x === 'string') {
      const key = path[path.length - 1];
      if (x.trim() && !MACHINERY_KEYS.has(key)) leaks.push(`${path.join('.')}: ${JSON.stringify(x).slice(0, 70)}`);
    } else if (Array.isArray(x)) x.forEach((v, i) => walk(v, [...path, i]));
    else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) walk(v, [...path, k]);
  };
  walk(parsed, []);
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
  assert.ok(templates.length, 'expected tools/br-data/br-data-template.json; has it been renamed or removed?');
  for (const f of templates) {
    const parsed = JSON.parse(readFileSync(join(root, f), 'utf8'));
    const leaks = templateLeaks(parsed);
    assert.deepEqual(leaks, [],
      `${f} is meant to be an empty skeleton, but these rows carry text. Blank them, or add the key to `
      + `MACHINERY_KEYS if the text really is the page's own arithmetic:\n  ${leaks.join('\n  ')}`);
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

test('every tool page loads only shared scripts that exist', () => {
  const dirs = readdirSync(join(root, 'tools')).filter(d => statSync(join(root, 'tools', d)).isDirectory());
  assert.ok(dirs.length >= 5);
  for (const d of dirs) {
    const html = readFileSync(join(root, 'tools', d, 'index.html'), 'utf8');
    for (const m of html.matchAll(/<script[^>]+src="(\/tools\/[^"]+)"/g)) {
      const f = m[1].replace(/^\/tools\//, '');
      assert.ok(statSync(join(root, 'tools', f), { throwIfNoEntry: false }), `tools/${d}/index.html loads ${m[1]}, which is not in the repository`);
    }
  }
});
