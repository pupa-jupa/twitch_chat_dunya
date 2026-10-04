import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

describe('configurator viewport layout', () => {
  it('keeps the inspector inside the viewport instead of creating a hidden horizontal page', () => {
    const cssPath = fileURLToPath(new URL('../index.css', import.meta.url));
    const css = readFileSync(cssPath, 'utf8');

    expect(css).toMatch(/html,\s*body\s*\{[^}]*width:\s*100%;[^}]*overflow:\s*hidden;/s);
    expect(css).toMatch(/#root\s*\{[^}]*width:\s*100vw;[^}]*max-width:\s*100vw;[^}]*overflow:\s*hidden;/s);
    expect(css).toMatch(/\.configurator-workspace\s*\{[^}]*width:\s*100%;[^}]*min-width:\s*0;[^}]*max-width:\s*100vw;/s);
    expect(css).toMatch(/\.configurator-workspace\s*>\s*\*\s*\{[^}]*min-width:\s*0;/s);
  });

  it('shows scroll affordances for configurator areas that can extend below the viewport', () => {
    const cssPath = fileURLToPath(new URL('../index.css', import.meta.url));
    const sourcePath = fileURLToPath(new URL('../components/ConfiguratorV2.tsx', import.meta.url));
    const css = readFileSync(cssPath, 'utf8');
    const source = readFileSync(sourcePath, 'utf8');

    expect(source).toContain('configurator-scroll-area min-h-0 flex-1 overflow-y-auto');
    expect(css).toMatch(/\.configurator-scroll-area\s*\{[^}]*scrollbar-width:\s*thin;/s);
    expect(css).toMatch(/\.configurator-scroll-area::\-webkit-scrollbar\s*\{[^}]*display:\s*block;[^}]*width:\s*8px;/s);
  });

  it('keeps the inspector beside the auto-fitted preview at scaled desktop widths', () => {
    const cssPath = fileURLToPath(new URL('../index.css', import.meta.url));
    const sourcePath = fileURLToPath(new URL('../components/ConfiguratorV2.tsx', import.meta.url));
    const css = readFileSync(cssPath, 'utf8');
    const source = readFileSync(sourcePath, 'utf8');

    expect(css).toMatch(/grid-template-columns:\s*minmax\(0,\s*1fr\)\s+clamp\(280px,\s*24vw,\s*340px\)/s);
    expect(css).not.toMatch(/@media\s*\(max-width:\s*900px\)[\s\S]*?grid-template-columns:\s*1fr/);
    expect(source).toContain('flex shrink-0 flex-wrap items-center justify-between');
    expect(source).toContain('flex flex-wrap items-center justify-end gap-1');
  });
});
