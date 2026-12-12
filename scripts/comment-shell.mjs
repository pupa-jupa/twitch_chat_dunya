import { createSourceIndex, parse as parseShell, walk } from 'sh-syntax/sync';
import { isMap, isScalar, isSeq, parse, parseDocument } from 'yaml';

export function shellRanges(source, preserveShebang = true) {
  const file = parseShell(source, { keepComments: true });
  const sourceIndex = createSourceIndex(source);
  const ranges = [];
  walk(file, node => {
    if (node.type !== 'Comment' || (preserveShebang && node.start === 0 && source.startsWith('#!'))) return;
    const start = sourceIndex(node.start);
    const end = sourceIndex(node.end);
    ranges.push([start, end - Number(source[end - 1] === '\r')]);
  });
  return ranges;
}

function rawCharacters({ offset, props, source, type }) {
  if (type === 'block-scalar') {
    offset += props.reduce((length, token) => length + token.source.length, 0);
  } else if (type === 'single-quoted-scalar' || type === 'double-quoted-scalar') {
    offset++;
    source = source.slice(1, -1);
  }

  const pattern = type === 'double-quoted-scalar'
    ? /\\(?:\r?\n[\t ]*|U[\da-fA-F]{8}|u[\da-fA-F]{4}|x[\da-fA-F]{2}|[\s\S])|[\s\S]/gu
    : type === 'single-quoted-scalar' ? /''|[\s\S]/gu : /[\s\S]/gu;

  const characters = [];
  for (const match of source.matchAll(pattern)) {
    const text = match[0];
    let value = text;
    if (type === 'double-quoted-scalar' && text.startsWith('\\')) {
      value = /^\\\r?\n/u.test(text) ? '' : parse(`"${text}"`);
    } else if (type === 'single-quoted-scalar' && text === "''") {
      value = "'";
    }
    for (const character of value.split('')) {
      characters.push({ character, start: offset + match.index, end: offset + match.index + text.length });
    }
  }
  return characters;
}

function workflowRanges(scalar) {
  const { value, srcToken } = scalar;
  const script = value.replace(/\$\{\{(?:'(?:''|[^'])*'|[^}']|\}(?!\}))*\}\}/gu, template => template.replace(/[^\r\n]/g, 'x'));
  const ranges = shellRanges(script, false);
  if (ranges.length === 0) return [];

  const raw = rawCharacters(srcToken);
  const whitespace = character => character !== undefined && /\s/u.test(character);
  let cursor = 0;
  const mapped = value.split('').map(character => {
    if (raw[cursor]?.character !== character) {
      while (whitespace(raw[cursor]?.character) && raw[cursor].character !== character
        && (!whitespace(character) || whitespace(raw[cursor + 1]?.character))) cursor++;
    }
    if (raw[cursor]?.character === character || (whitespace(character) && whitespace(raw[cursor]?.character))) {
      const position = raw[cursor];
      cursor++;
      return position;
    }
    if (!whitespace(character)) throw new Error('Unable to locate the workflow shell comment in its YAML scalar');
    const boundary = raw[cursor]?.start ?? raw.at(-1)?.end ?? srcToken.offset;
    return { start: boundary, end: boundary };
  });
  return ranges.map(([start, end]) => [mapped[start].start, mapped[end - 1].end]);
}

function defaultShell(job) {
  const runner = job.get('runs-on');
  const labels = isMap(runner) ? runner.get('labels') : runner;
  const names = isSeq(labels) ? labels.items.map(item => item?.value) : [labels];
  if (names.some(name => typeof name === 'string' && /^(?:ubuntu|linux|macos|osx)(?:-|$)/iu.test(name))) return 'bash';
  return undefined;
}

export function workflowShellRanges(path, source) {
  if (!/^\.github\/workflows\/[^/]+\.ya?ml$/iu.test(path)) return [];
  const document = parseDocument(source, { keepSourceTokens: true });
  const jobs = document.get('jobs');
  if (!isMap(jobs)) return [];
  const workflowShell = document.getIn(['defaults', 'run', 'shell']);
  const ranges = [];
  for (const { value: job } of jobs.items) {
    if (!isMap(job)) continue;
    const steps = job.get('steps');
    if (!isSeq(steps)) continue;
    const jobShell = job.getIn(['defaults', 'run', 'shell']) ?? workflowShell ?? defaultShell(job);
    for (const step of steps.items) {
      if (!isMap(step)) continue;
      const run = step.get('run', true);
      const shell = step.get('shell') ?? jobShell;
      if (isScalar(run) && typeof run.value === 'string' && typeof shell === 'string'
        && /^(?:\S*\/)?(?:bash|sh)(?:\s|$)/u.test(shell.trim())) ranges.push(...workflowRanges(run));
    }
  }
  return ranges;
}
