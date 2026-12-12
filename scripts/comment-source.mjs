import { parse as parseScript } from '@babel/parser';
import { isTokenComment, tokenize } from '@csstools/css-tokenizer';
import { parser as parsePython } from '@lezer/python';
import { DecodingMode, EntityDecoder, htmlDecodeTree } from 'entities/decode';
import { parse as parseHtml } from 'parse5';
import { SaxesParser } from 'saxes';
import ts from 'typescript';
import { Parser as YamlParser } from 'yaml';
import { basename, extname } from 'node:path';
import { shellRanges, workflowShellRanges } from './comment-shell.mjs';

const languages = {
  '.js': 'JavaScript',
  '.mjs': 'JavaScript',
  '.cjs': 'JavaScript',
  '.jsx': 'JavaScript',
  '.ts': 'TypeScript',
  '.mts': 'TypeScript',
  '.cts': 'TypeScript',
  '.tsx': 'TypeScript',
  '.css': 'CSS',
  '.html': 'HTML',
  '.htm': 'HTML',
  '.svg': 'XML',
  '.xml': 'XML',
  '.py': 'Python',
  '.sh': 'Bash/sh',
  '.bash': 'Bash/sh',
  '.yml': 'YAML',
  '.yaml': 'YAML',
  '.json': 'JSON',
  '.jsonc': 'JSON',
};

const generatedFiles = new Set([
  'package-lock.json',
  'skills-lock.json',
  'src/assets/kiku/kiku-message-base.svg',
  'src/assets/kiku/kiku-message-flowers.svg',
  'src/assets/kiku/kiku-message-paws.svg',
]);

export function sourceLanguage(path) {
  if (generatedFiles.has(path) || /^(?:node_modules|dist|output|coverage)\//u.test(path)
    || path.startsWith('src/assets/chat-skins/generated/')) return undefined;

  const name = basename(path);
  if (name === '.gitignore' || name === '.gitattributes') return 'Git config';
  return languages[extname(path).toLowerCase()];
}

function scriptRanges(source, path, inline = false) {
  const extension = extname(path).toLowerCase();
  const plugins = [];
  if (['.ts', '.tsx', '.mts', '.cts'].includes(extension)) {
    plugins.push(['typescript', { dts: /\.d\.(?:ts|mts|cts)$/u.test(path) }]);
  }
  if (['.js', '.jsx', '.tsx'].includes(extension)) plugins.push('jsx');

  const ast = parseScript(source, {
    sourceType: extension === '.cjs' ? 'commonjs' : 'unambiguous',
    allowReturnOutsideFunction: inline,
    attachComment: false,
    plugins,
  });
  return ast.comments.map(({ start, end }) => [start, end]);
}

function cssRanges(source) {
  return tokenize({ css: source })
    .filter(isTokenComment)
    .map(([, , start, inclusiveEnd]) => [start, inclusiveEnd + 1]);
}

function jsonRanges(source) {
  const scanner = ts.createScanner(ts.ScriptTarget.Latest, false, ts.LanguageVariant.Standard, source);
  const ranges = [];
  for (let token = scanner.scan(); token !== ts.SyntaxKind.EndOfFileToken; token = scanner.scan()) {
    if (token === ts.SyntaxKind.SingleLineCommentTrivia || token === ts.SyntaxKind.MultiLineCommentTrivia) {
      ranges.push([scanner.getTokenStart(), scanner.getTokenEnd()]);
    }
  }
  return ranges;
}

function pythonRanges(source) {
  const ranges = [];
  parsePython.parse(source).iterate({
    enter({ name, from, to }) {
      if (name === 'Comment') ranges.push([from, to]);
    },
  });
  return ranges;
}

function yamlRanges(source, path) {
  const ranges = [];
  function visit(token) {
    if (!token || typeof token !== 'object') return;
    if (token.type === 'comment') {
      ranges.push([token.offset, token.offset + token.source.length]);
      return;
    }
    for (const child of Object.values(token)) visit(child);
  }
  for (const token of new YamlParser().parse(source)) visit(token);
  ranges.push(...workflowShellRanges(path, source));
  return ranges;
}

function markupCode(tag, type = '') {
  const mime = type.trim().toLowerCase().split(';')[0].trim();
  if (tag === 'style' && (mime === '' || mime === 'text/css')) return cssRanges;
  if (tag !== 'script') return undefined;
  if (['application/json', 'application/ld+json', 'importmap', 'speculationrules'].includes(mime)) return jsonRanges;
  if (mime === '' || mime === 'module' || /^(?:application|text)\/(?:x-)?(?:java|ecma)script$/u.test(mime)) {
    return source => scriptRanges(source, 'inline.mjs');
  }
  return undefined;
}

function offsetRanges(source, start, scan) {
  return scan(source).map(([from, to]) => [start + from, start + to]);
}

function decodedRanges(chunks, scan) {
  const starts = [];
  const ends = [];
  let decoded = '';
  let chunkStart = 0;
  let rawIndex = 0;
  function append(value, length) {
    decoded += value;
    for (let index = 0; index < value.length; index++) {
      starts.push(chunkStart + rawIndex);
      ends.push(chunkStart + rawIndex + length);
    }
  }
  const decoder = new EntityDecoder(htmlDecodeTree, (point, consumed) => append(String.fromCodePoint(point), consumed));

  for (const { raw, start, mode } of chunks) {
    chunkStart = start;
    rawIndex = 0;
    while (rawIndex < raw.length) {
      if (mode !== undefined && raw[rawIndex] === '&') {
        decoder.startEntity(mode);
        const length = decoder.write(raw, rawIndex + 1);
        const consumed = length < 0 ? decoder.end() : length;
        if (consumed > 0) {
          rawIndex += consumed;
          continue;
        }
      }
      append(raw[rawIndex], 1);
      rawIndex++;
    }
  }
  return scan(decoded).map(([start, end]) => [starts[start], ends[end - 1]]);
}

function attributeCode(name) {
  if (name === 'style') return cssRanges;
  if (/^on[a-z]+$/u.test(name)) return code => scriptRanges(code, 'inline.mjs', true);
  return undefined;
}

function htmlRanges(source) {
  const ranges = [];
  function visit(node) {
    const location = node.sourceCodeLocation;
    if (node.nodeName === '#comment') ranges.push([location.startOffset, location.endOffset]);

    if (location?.startTag) {
      const type = node.attrs.find(attr => attr.name === 'type')?.value;
      const scan = markupCode(node.tagName, type);
      if (scan) {
        const start = location.startTag.endOffset;
        const end = location.endTag?.startOffset ?? location.endOffset;
        ranges.push(...offsetRanges(source.slice(start, end), start, scan));
      }

      for (const attr of node.attrs) {
        const attribute = location.attrs?.[attr.name];
        if (!attribute) continue;
        const scanAttribute = attributeCode(attr.name);
        if (!scanAttribute) continue;
        const raw = source.slice(attribute.startOffset, attribute.endOffset);
        const prefix = /^[^\s=]+\s*=\s*(["']?)/u.exec(raw);
        if (!prefix) continue;
        const value = raw.slice(prefix[0].length, prefix[1] ? -1 : undefined);
        ranges.push(...decodedRanges([{
          raw: value, start: attribute.startOffset + prefix[0].length, mode: DecodingMode.Attribute,
        }], scanAttribute));
      }
    }

    for (const child of node.childNodes ?? []) visit(child);
    if (node.content) visit(node.content);
  }
  visit(parseHtml(source, { sourceCodeLocationInfo: true, scriptingEnabled: false }));
  return ranges;
}

function xmlCodeRanges(source, start, scan) {
  const chunks = [];
  let offset = 0;
  for (const match of source.matchAll(/<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>/gu)) {
    chunks.push({ raw: source.slice(offset, match.index), start: start + offset, mode: DecodingMode.Strict });
    if (match[1] !== undefined) chunks.push({ raw: match[1], start: start + match.index + '<![CDATA['.length });
    offset = match.index + match[0].length;
  }
  chunks.push({ raw: source.slice(offset), start: start + offset, mode: DecodingMode.Strict });
  if (chunks.some(({ raw, mode }) => mode === DecodingMode.Strict && raw.includes('<'))) return [];
  return decodedRanges(chunks, scan);
}

function xmlRanges(source) {
  const ranges = [];
  const elements = [];
  const parser = new SaxesParser();
  let tagStart;
  parser.on('comment', () => {
    const end = parser.position + 1;
    ranges.push([source.lastIndexOf('<!--', end - 4), end]);
  });
  parser.on('opentagstart', () => {
    tagStart = source.lastIndexOf('<', parser.position - 1);
  });
  parser.on('opentag', tag => {
    elements.push({ start: parser.position, tag });
    if (!Object.keys(tag.attributes).some(attributeCode)) return;

    const opening = source.slice(tagStart, parser.position);
    for (const match of opening.matchAll(/([^\s=]+)(\s*=\s*)(["'])([\s\S]*?)\3/gu)) {
      const scan = attributeCode(match[1]);
      if (!scan) continue;
      const start = tagStart + match.index + match[1].length + match[2].length + 1;
      ranges.push(...decodedRanges([{ raw: match[4], start, mode: DecodingMode.Strict }], scan));
    }
  });
  parser.on('closetag', () => {
    const { start, tag } = elements.pop();
    const scan = markupCode(tag.name.split(':').at(-1), tag.attributes.type);
    if (!scan || tag.isSelfClosing) return;
    const end = source.lastIndexOf('</', parser.position - 1);
    ranges.push(...xmlCodeRanges(source.slice(start, end), start, scan));
  });
  parser.write(source).close();
  return ranges;
}

function gitConfigRanges(source, path) {
  const pattern = basename(path) === '.gitignore' ? /^#[^\r\n]*/gmu : /^[\t ]*#[^\r\n]*/gmu;
  return Array.from(source.matchAll(pattern), match => [match.index + match[0].indexOf('#'), match.index + match[0].length]);
}

const scanByLanguage = {
  JavaScript: scriptRanges,
  TypeScript: scriptRanges,
  CSS: cssRanges,
  HTML: htmlRanges,
  XML: xmlRanges,
  Python: pythonRanges,
  'Bash/sh': source => shellRanges(source),
  YAML: yamlRanges,
  JSON: jsonRanges,
  'Git config': gitConfigRanges,
};

export function scanSource(path, source) {
  const language = sourceLanguage(path);
  const ranges = scanByLanguage[language](source, path).sort(([a], [b]) => a - b);
  const lineStarts = [0, ...Array.from(source.matchAll(/\r\n|[\n\r\u2028\u2029]/gu), match => match.index + match[0].length)];
  let lineIndex = 0;
  const coveredLines = new Set();
  const comments = ranges.map(([start, end]) => {
    while (lineStarts[lineIndex + 1] <= start) lineIndex++;
    let lastLine = lineIndex;
    while (lineStarts[lastLine + 1] < end) lastLine++;
    for (let line = lineIndex; line <= lastLine; line++) coveredLines.add(line);
    return {
      start,
      end,
      line: lineIndex + 1,
      column: start - lineStarts[lineIndex] + 1,
      lines: lastLine - lineIndex + 1,
      text: source.slice(start, end),
    };
  });
  return {
    path,
    language,
    sourceLines: lineStarts.length - Number(lineStarts.at(-1) === source.length),
    commentLines: coveredLines.size,
    comments,
  };
}
