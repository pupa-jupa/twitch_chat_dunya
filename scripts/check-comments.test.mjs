import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { scanSource, sourceLanguage } from './comment-source.mjs';

function comments(path, source) {
  return scanSource(path, source).comments.map(({ text }) => text);
}

test('TypeScript and JSX distinguish comments from literals and visible text', () => {
  const source = [
    'const url = "https://example.com/*path*/";',
    'const regex = /\\/\\/literal|\\/\\*/u;',
    'const text = `/* template */ ${ /* expression */ 12 }`;',
    'const node = <div title="/* attribute */">// text {/* JSX */}</div>; // trailing',
  ].join('\n');
  assert.deepEqual(comments('example.tsx', source), ['/* expression */', '/* JSX */', '// trailing']);
  assert.deepEqual(comments('src/vite-env.d.ts', '/// <reference types="vite/client" />'), [
    '/// <reference types="vite/client" />',
  ]);
});

test('CSS tracks mixed lines and ignores strings and URLs', () => {
  const source = 'a { content: "/* string */"; background: URL(https://example.com/a/*path*/b); /* live */ color: var(/* another */--x); }';
  const result = scanSource('example.css', source);
  assert.equal(result.commentLines, 1);
  assert.deepEqual(result.comments.map(comment => [comment.text, comment.line, comment.column, comment.lines]), [
    ['/* live */', 1, source.indexOf('/* live */') + 1, 1],
    ['/* another */', 1, source.indexOf('/* another */') + 1, 1],
  ]);
  assert.deepEqual(comments('example.css', 'a /* first\r\nsecond */ {}'), ['/* first\r\nsecond */']);
  assert.equal(scanSource('example.css', 'a /* first\r\nsecond */ {}').commentLines, 2);
});

test('HTML scans markup, embedded languages, attributes and template contents', () => {
  const source = [
    '<!-- markup -->',
    '<style>p {content:"/* literal */"; /* stylesheet */}</style>',
    '<script>const text = "<!-- literal -->"; // script\n</script>',
    '<script type="application/ld+json">{"text":"// literal"} /* json */</script>',
    '<script type="text/plain">/* literal */</script>',
    '<textarea><!-- literal --></textarea>',
    '<template><!-- template --></template>',
    '<button style="--x:&quot;/* literal */&quot;; /* inline */" onclick="return true; &#47;&#47; event">x</button>',
  ].join('\n');
  assert.deepEqual(comments('example.html', source), [
    '<!-- markup -->', '/* stylesheet */', '// script', '/* json */', '<!-- template -->', '/* inline */', '&#47;&#47; event',
  ]);
});

test('XML distinguishes comments, CDATA, escaped text and inline styles', () => {
  const source = [
    '<svg xmlns="http://www.w3.org/2000/svg"><!-- markup -->',
    '<text><![CDATA[<!-- literal -->]]></text><text>&lt;!-- literal --&gt;</text>',
    '<style><![CDATA[a { /* stylesheet */ }]]> b { /* after */ }<!-- XML comment --></style>',
    '<path style=\'--x:"/* literal */"; /* attribute */\' onclick="return true; &#47;&#47; click"/>',
    '</svg>',
  ].join('\r\n');
  assert.deepEqual(comments('example.svg', source), [
    '<!-- markup -->', '/* stylesheet */', '/* after */', '<!-- XML comment -->', '/* attribute */', '&#47;&#47; click',
  ]);
});

test('Python, YAML, JSON and Git config distinguish syntax from data', () => {
  const python = [
    '"""A module docstring with # text."""',
    'x = "# literal"  # actual',
    'y = f"{x} # literal"',
    'z = f"""{',
    '    x  # interpolation',
    '}"""',
  ].join('\n');
  assert.deepEqual(comments('example.py', python), ['# actual', '# interpolation']);
  assert.deepEqual(comments('example.yml', [
    '# top', 'quoted: "# literal" # trailing', 'block: | # header', '  # scalar', 'url: https://site/#literal',
  ].join('\n')), ['# top', '# trailing', '# header']);
  assert.deepEqual(comments('example.jsonc', '{"glob":"src/**/*", "url":"https://site" /* actual */}'), ['/* actual */']);
  assert.deepEqual(comments('.gitignore', '# actual\n\\#literal\nsrc/**/* # filename'), ['# actual']);
  assert.deepEqual(comments('.gitattributes', ' # actual\n*.svg text eol=lf'), ['# actual']);
});

test('Bash comments exclude quoted hashes, here-doc data and workflow expressions', () => {
  const script = [
    'echo "# літерал" # shell comment',
    "cat <<'EOF'",
    '# here-doc data',
    'EOF',
    '# after here-doc',
  ];
  assert.deepEqual(comments('example.sh', ['#!/usr/bin/env bash', ...script].join('\r\n')), [
    '# shell comment', '# after here-doc',
  ]);

  const workflow = [
    'env:',
    '  SCRIPT_TEXT: |',
    '    # unrelated YAML scalar',
    'jobs:',
    '  build:',
    '    runs-on: ubuntu-latest',
    '    steps:',
    '      - run: | # YAML header',
    ...script.map(line => `          ${line}`),
    '          echo "${{ format(\'{0}\', \'😀 # template expression\') }}" # after expression',
    '      - run: \'echo \'\'# literal\'\' # single-quoted scalar\'',
    '      - run: "echo \\x23 escaped scalar"',
    '      - run: >-',
    '          echo folded',
    '          # folded scalar',
    '      - shell: pwsh',
    '        run: |',
    '          # command for a different shell',
  ].join('\r\n');
  assert.deepEqual(comments('.github/workflows/example.yml', workflow), [
    '# YAML header', '# shell comment', '# after here-doc', '# after expression', '# single-quoted scalar',
    '\\x23 escaped scalar', '# folded scalar',
  ]);
});

test('the inventory covers authored files independently of location and excludes named outputs', () => {
  for (const path of ['new/feature.ts', 'packages/extensions.jsx', 'deep/.gitignore', 'tsconfig.json', '.github/workflows/ci.yml']) {
    assert.ok(sourceLanguage(path), path);
  }
  for (const path of ['docs/example.md', 'dist/index.html', 'src/assets/kiku/kiku-message-base.svg', 'package-lock.json']) {
    assert.equal(sourceLanguage(path), undefined, path);
  }
});

test('the CLI rejects additions, replacements, stale exceptions and baseline inflation', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'twitch-comment-check-'));
  t.after(() => rmSync(cwd, { force: true, recursive: true }));
  const script = fileURLToPath(new URL('./check-comments.mjs', import.meta.url));
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  const put = (path, content) => writeFileSync(join(cwd, path), content);
  const lint = (...args) => spawnSync(process.execPath, [script, ...args], { cwd, encoding: 'utf8' });
  const setBaseline = entries => put('scripts/comment-baseline.json', JSON.stringify({ comments: entries }));

  git('init', '-q');
  git('config', 'user.name', 'Comment lint test');
  git('config', 'user.email', 'comment-lint@example.invalid');
  mkdirSync(join(cwd, 'scripts'));
  put('.gitignore', 'ignored/\n');
  put('existing.ts', '// legacy\nexport const value = 1;\n');
  git('add', '.');
  git('commit', '-qm', 'Original sources');
  const original = git('rev-parse', 'HEAD');

  const allowed = { path: 'existing.ts', text: '// legacy' };
  setBaseline([allowed]);
  assert.equal(lint().status, 0);
  const inventory = JSON.parse(lint('--inventory', '--base', original).stdout);
  assert.equal(inventory.totals.comments, 1);
  assert.equal(inventory.files.find(file => file.path === 'existing.ts').comments[0].text, allowed.text);
  git('add', 'scripts/comment-baseline.json');
  git('commit', '-qm', 'Legacy comment baseline');
  const base = git('rev-parse', 'HEAD');

  mkdirSync(join(cwd, 'ignored'));
  put('ignored/ignored.ts', '// ignored\n');
  assert.equal(lint().status, 0);

  put('new feature.ts', '// newly added\n');
  let result = lint();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /New comment: new feature\.ts:1:1/u);
  rmSync(join(cwd, 'new feature.ts'));

  put('existing.ts', '// replacement\nexport const value = 1;\n');
  result = lint();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /New comment: existing\.ts:1:1/u);
  assert.match(result.stderr, /Stale baseline entry: existing\.ts/u);

  const replacement = { path: 'existing.ts', text: '// replacement' };
  setBaseline([replacement]);
  git('add', 'existing.ts', 'scripts/comment-baseline.json');
  git('commit', '-qm', 'Attempt to replace baseline entry');
  result = lint('--base', base);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Baseline growth: existing\.ts "\/\/ replacement"/u);

  setBaseline([allowed]);
  put('existing.ts', '// legacy\n// legacy\nexport const value = 1;\n');
  result = lint('--base', base);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /New comment: existing\.ts:2:1/u);

  put('existing.ts', 'export const value = 1;\n');
  assert.equal(lint('--base', base).status, 1);
  assert.equal(lint('--base', base, '--prune').status, 0);
  assert.deepEqual(JSON.parse(readFileSync(join(cwd, 'scripts/comment-baseline.json'), 'utf8')), { comments: [] });
  assert.equal(lint('--base', base).status, 0);
});
