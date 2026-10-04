function collectReferences(markup) {
  const references = new Set();
  for (const match of markup.matchAll(/url\(\s*#([^\s)]+)\s*\)/gu)) references.add(match[1]);
  for (const match of markup.matchAll(/(?:href|xlink:href)\s*=\s*["']#([^"']+)["']/gu)) {
    references.add(match[1]);
  }
  return references;
}

function splitTopLevelElements(markup) {
  const elements = [];
  const tagPattern = /<!--[\s\S]*?-->|<\/?[A-Za-z_][^>]*?>/gu;
  let depth = 0;
  let start = -1;

  for (const match of markup.matchAll(tagPattern)) {
    const tag = match[0];
    if (tag.startsWith('<!--') || tag.startsWith('<?') || tag.startsWith('<!')) continue;
    const isClosing = tag.startsWith('</');
    const isSelfClosing = /\/\s*>$/u.test(tag);

    if (!isClosing) {
      if (depth === 0) start = match.index;
      if (!isSelfClosing) depth += 1;
      if (isSelfClosing && depth === 0 && start >= 0) {
        elements.push(markup.slice(start, match.index + tag.length));
        start = -1;
      }
      continue;
    }

    depth -= 1;
    if (depth === 0 && start >= 0) {
      elements.push(markup.slice(start, match.index + tag.length));
      start = -1;
    }
  }

  if (depth !== 0) throw new Error('Unbalanced SVG markup while extracting Kiku assets');
  return elements;
}

function scanElements(markup) {
  const nodes = [];
  const stack = [];
  const tagPattern = /<!--[\s\S]*?-->|<\/?[A-Za-z_][^>]*?>/gu;

  for (const match of markup.matchAll(tagPattern)) {
    const raw = match[0];
    if (raw.startsWith('<!--') || raw.startsWith('<?') || raw.startsWith('<!')) continue;
    if (raw.startsWith('</')) {
      const node = stack.pop();
      if (!node) throw new Error('Unexpected closing tag in SVG markup');
      node.end = match.index + raw.length;
      continue;
    }

    const name = raw.match(/^<([^\s/>]+)/u)?.[1];
    if (!name) continue;
    const node = {
      name,
      start: match.index,
      end: match.index + raw.length,
      open: raw,
      parent: stack.at(-1) ?? null,
    };
    nodes.push(node);
    if (!/\/\s*>$/u.test(raw)) stack.push(node);
  }

  if (stack.length > 0) throw new Error('Unbalanced SVG element markup');
  return nodes;
}

function matchesReferences(node, references) {
  return (references.clipIds ?? []).some(id => node.open.includes(`clip-path="url(#${id})"`) || node.open.includes(`clip-path='url(#${id})'`)) ||
    (references.maskIds ?? []).some(id => node.open.includes(`mask="url(#${id})"`) || node.open.includes(`mask='url(#${id})'`));
}

function removeRanges(markup, ranges) {
  let result = markup;
  for (const range of [...ranges].sort((a, b) => b.start - a.start)) {
    result = result.slice(0, range.start) + result.slice(range.end);
  }
  return result;
}

export function removeElementsByReferences(markup, references) {
  const nodes = scanElements(markup);
  const selected = new Set(nodes.filter(node => matchesReferences(node, references)));
  const outermost = [...selected].filter(node => {
    let parent = node.parent;
    while (parent) {
      if (selected.has(parent)) return false;
      parent = parent.parent;
    }
    return true;
  });
  return removeRanges(markup, outermost);
}

export function selectElementsByReferences(markup, references) {
  const nodes = scanElements(markup);
  const selected = new Set(nodes.filter(node => matchesReferences(node, references)));
  const outermost = [...selected].filter(node => {
    let parent = node.parent;
    while (parent) {
      if (selected.has(parent)) return false;
      parent = parent.parent;
    }
    return true;
  });
  return outermost.map(node => markup.slice(node.start, node.end)).join('\n');
}

export function retainElementsByReferences(markup, references) {
  const nodes = scanElements(markup);
  const selected = new Set(nodes.filter(node => matchesReferences(node, references)));
  const retained = new Set(selected);

  for (const node of selected) {
    let parent = node.parent;
    while (parent) {
      retained.add(parent);
      parent = parent.parent;
    }
  }
  for (const node of nodes) {
    let parent = node.parent;
    while (parent) {
      if (selected.has(parent)) {
        retained.add(node);
        break;
      }
      parent = parent.parent;
    }
  }

  const removed = nodes.filter(node => !retained.has(node) && (!node.parent || retained.has(node.parent)));
  return removeRanges(markup, removed);
}

export function findElementMarkupByAttribute(markup, attribute, value) {
  const escapedAttribute = attribute.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
  const attributePattern = new RegExp(`${escapedAttribute}\\s*=\\s*(["'])(.*?)\\1`, 'u');
  const decodeAttribute = rawValue => rawValue
    .replace(/&#x([0-9a-f]+);/giu, (_, hex) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#([0-9]+);/gu, (_, decimal) => String.fromCodePoint(Number.parseInt(decimal, 10)))
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'")
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&');
  const node = scanElements(markup).find(candidate => {
    const match = candidate.open.match(attributePattern);
    return match ? decodeAttribute(match[2]) === value : false;
  });
  if (!node) throw new Error(`Could not find SVG element with ${attribute}=${value}`);
  return markup.slice(node.start, node.end);
}

export function removeElementsByOpenTagFragments(markup, fragmentSets) {
  const nodes = scanElements(markup);
  const selected = new Set(nodes.filter(node => (
    fragmentSets.some(fragments => fragments.every(fragment => node.open.includes(fragment)))
  )));
  const outermost = [...selected].filter(node => {
    let parent = node.parent;
    while (parent) {
      if (selected.has(parent)) return false;
      parent = parent.parent;
    }
    return true;
  });
  return removeRanges(markup, outermost);
}

export function createTargetLayeredSvg(source, { baseHiddenSelectors, pawVisibleSelectors }) {
  const rootOpen = source.match(/<svg\b[^>]*>/u)?.[0];
  if (!rootOpen) throw new Error('Expected an SVG root for the Kiku layered asset');

  const scopedBaseSelectors = baseHiddenSelectors
    .map(selector => `#kiku-base-mode:target~g ${selector}`)
    .join(',');
  const scopedPawSelectors = pawVisibleSelectors
    .flatMap(selector => [
      `#kiku-paw-mode:target~g ${selector}`,
      `#kiku-paw-mode:target~g ${selector} *`,
    ])
    .join(',');
  const modeMarkup = [
    '<style>',
    `${scopedBaseSelectors}{display:none!important}`,
    '#kiku-paw-mode:target~g{visibility:hidden!important}',
    `${scopedPawSelectors}{visibility:visible!important}`,
    '</style>',
    '<g id="kiku-base-mode" style="display:none"/>',
    '<g id="kiku-paw-mode" style="display:none"/>',
  ].join('');

  return source.replace(rootOpen, `${rootOpen}\n${modeMarkup}`);
}

export function extractSvgDocument(source, visibleMarkup) {
  const rootOpen = source.match(/<svg\b[^>]*>/u)?.[0];
  const defsMatch = source.match(/<defs\b[^>]*>([\s\S]*?)<\/defs>/u);
  if (!rootOpen || !defsMatch) throw new Error('Expected an SVG root with a defs block');

  const definitions = splitTopLevelElements(defsMatch[1]);
  const ownerById = new Map();
  definitions.forEach((definition, index) => {
    for (const match of definition.matchAll(/\bid\s*=\s*["']([^"']+)["']/gu)) {
      ownerById.set(match[1], index);
    }
  });

  const selectedIndexes = new Set();
  const pending = [...collectReferences(visibleMarkup)];
  const visitedReferences = new Set();
  while (pending.length > 0) {
    const reference = pending.pop();
    if (!reference || visitedReferences.has(reference)) continue;
    visitedReferences.add(reference);
    const ownerIndex = ownerById.get(reference);
    if (ownerIndex === undefined) continue;
    if (!selectedIndexes.has(ownerIndex)) {
      selectedIndexes.add(ownerIndex);
      for (const dependency of collectReferences(definitions[ownerIndex])) pending.push(dependency);
    }
  }

  const selectedDefinitions = definitions.filter((_, index) => selectedIndexes.has(index));
  return `${rootOpen}\n<defs>\n${selectedDefinitions.join('\n')}\n</defs>\n<g data-kiku-extracted-art="">\n${visibleMarkup}\n</g>\n</svg>\n`;
}
