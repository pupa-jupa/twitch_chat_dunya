import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { JSDOM } from 'jsdom';
import { init, parse } from 'es-module-lexer';

export async function validateStandaloneBuild(directory) {
  const files = readdirSync(directory);
  if (files.length !== 1 || files[0] !== 'index.html') {
    throw new Error('Expected exactly one dist/index.html; found: ' + files.join(', '));
  }
  const dom = new JSDOM(readFileSync(resolve(directory, 'index.html'), 'utf8'));
  try {
    const document = dom.window.document;
    const inlineEntry = [...document.querySelectorAll('script[type="module"]')]
      .some(script => !script.hasAttribute('src') && script.textContent.trim());
    if (!document.getElementById('root') || !inlineEntry) {
      throw new Error('Missing application root or inline application module');
    }
    if (document.querySelector('script[src], link[rel~="stylesheet"], link[rel~="modulepreload"]')) {
      throw new Error('JavaScript and CSS must be inlined');
    }
    await init;
    for (const script of document.querySelectorAll('script')) {
      if (script.type && !['module', 'text/javascript', 'application/javascript'].includes(script.type)) continue;
      const [imports] = parse(script.textContent);
      if (imports.some(dependency => dependency.d !== -2)) {
        throw new Error('Module dependencies must be inlined');
      }
    }
    const isEmbeddedOrRemote = value => /^(?:data:|https?:|\/\/|#)/i.test(value.trim());
    for (const element of document.querySelectorAll('[src], link[href], image[href], use[href]')) {
      const value = element.getAttribute('src') ?? element.getAttribute('href');
      if (value && !isEmbeddedOrRemote(value)) throw new Error('Local resource was not inlined: ' + value);
    }
    const styles = [
      ...[...document.querySelectorAll('style')].map(style => style.textContent),
      ...[...document.querySelectorAll('[style]')].map(element => element.getAttribute('style')),
    ];
    for (const style of styles) {
      const css = style.replace(/\/\*[\s\S]*?\*\//g, '');
      const references = [
        ...css.matchAll(/url\(\s*(['"]?)(.*?)\1\s*\)/gi),
        ...css.matchAll(/@import\s+(['"])(.*?)\1/gi),
      ];
      for (const match of references) {
        if (!isEmbeddedOrRemote(match[2])) throw new Error('Local CSS resource was not inlined: ' + match[2]);
      }
    }
  } finally {
    dom.window.close();
  }
  return resolve(directory, 'index.html');
}
