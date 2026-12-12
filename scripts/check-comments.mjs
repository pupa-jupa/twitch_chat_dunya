import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { scanSource, sourceLanguage } from './comment-source.mjs';

const baselinePath = 'scripts/comment-baseline.json';
const formatBaseline = comments => `${JSON.stringify({ comments }, null, 2)}\n`;

function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
}

function commitFor(ref) {
  return git('rev-parse', '--verify', '--end-of-options', `${ref}^{commit}`).trim();
}

function gitTree(commit) {
  return git('ls-tree', '-r', '-z', '--name-only', commit).split('\0').filter(Boolean);
}

function readInventory(paths, readSource) {
  const files = [];
  for (const path of [...new Set(paths)].sort()) {
    if (!sourceLanguage(path)) continue;
    const source = readSource(path);
    if (source === undefined) continue;
    try {
      files.push(scanSource(path, source));
    } catch (error) {
      throw new Error(`${path}: ${error.message}`, { cause: error });
    }
  }
  const totals = files.reduce((totals, file) => ({
    sourceFiles: totals.sourceFiles + 1,
    sourceLines: totals.sourceLines + file.sourceLines,
    commentFiles: totals.commentFiles + Number(file.comments.length > 0),
    comments: totals.comments + file.comments.length,
    commentLines: totals.commentLines + file.commentLines,
  }), { sourceFiles: 0, sourceLines: 0, commentFiles: 0, comments: 0, commentLines: 0 });
  return { totals, files };
}

function workingInventory() {
  const paths = git('ls-files', '--cached', '--others', '--exclude-standard', '-z').split('\0').filter(Boolean);
  return readInventory(paths, path => existsSync(path) ? readFileSync(path, 'utf8') : undefined);
}

function commitInventory(commit, paths = gitTree(commit)) {
  return readInventory(paths, path => git('show', `${commit}:${path}`));
}

function flattenComments({ files }) {
  return files.flatMap(({ path, comments }) => comments.map(comment => ({ path, ...comment })));
}

function readBaseline(contents) {
  const { comments } = JSON.parse(contents);
  if (!Array.isArray(comments) || comments.some(entry => (
    typeof entry?.path !== 'string' || typeof entry?.text !== 'string' || !entry.text
  ))) throw new Error(`Invalid comment entries in ${baselinePath}`);
  return comments;
}

function previousComments(commit) {
  const paths = gitTree(commit);
  if (paths.includes(baselinePath)) return readBaseline(git('show', `${commit}:${baselinePath}`));
  return flattenComments(commitInventory(commit, paths));
}

function unmatched(entries, allowance) {
  const key = ({ path, text }) => JSON.stringify([path, text.replaceAll('\r\n', '\n')]);
  const remaining = new Map();
  for (const entry of allowance) {
    const id = key(entry);
    remaining.set(id, (remaining.get(id) ?? 0) + 1);
  }
  return entries.filter(entry => {
    const id = key(entry);
    const count = remaining.get(id) ?? 0;
    if (count === 0) return true;
    remaining.set(id, count - 1);
    return false;
  });
}

function describe(entry) {
  const location = entry.line ? `${entry.path}:${entry.line}:${entry.column}` : entry.path;
  return `${location} ${JSON.stringify(entry.text.split(/\r?\n/u)[0])}`;
}

function main() {
  const { values } = parseArgs({ options: {
    inventory: { type: 'boolean' },
    prune: { type: 'boolean' },
    base: { type: 'string' },
  } });
  if (values.inventory && values.prune) throw new Error('--inventory and --prune are mutually exclusive');

  process.chdir(git('rev-parse', '--show-toplevel').trim());
  if (values.inventory) {
    const inventory = values.base ? commitInventory(commitFor(values.base)) : workingInventory();
    console.log(JSON.stringify(inventory, null, 2));
    return;
  }

  const baseline = readBaseline(readFileSync(baselinePath, 'utf8'));
  const inventory = workingInventory();
  const current = flattenComments(inventory);
  const additions = unmatched(current, baseline);
  const stale = unmatched(baseline, current);
  const growth = unmatched(baseline, previousComments(commitFor(values.base ?? 'HEAD')));

  for (const entry of additions) console.error(`New comment: ${describe(entry)}`);
  for (const entry of growth) console.error(`Baseline growth: ${describe(entry)}`);
  if (!values.prune) {
    for (const entry of stale) console.error(`Stale baseline entry: ${describe(entry)}`);
    if (stale.length > 0) console.error('Remove stale entries with npm run lint:comments -- --prune.');
  }
  if (additions.length > 0 || growth.length > 0 || (stale.length > 0 && !values.prune)) {
    process.exitCode = 1;
    return;
  }

  if (values.prune && stale.length > 0) {
    writeFileSync(baselinePath, formatBaseline(unmatched(baseline, stale)));
  }
  console.log(`Comment check passed for ${inventory.totals.sourceFiles} files with ${current.length} baseline comments.`);
}

try {
  main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
