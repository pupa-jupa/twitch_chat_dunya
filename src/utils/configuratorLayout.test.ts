import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const globalCss = readFileSync(new URL('../index.css', import.meta.url), 'utf8');
const studio = readFileSync(new URL('../components/studio.css', import.meta.url), 'utf8');

describe('configurator viewport layout', () => {
  it('bounds the editor and allows both columns to shrink inside the viewport', () => {
    expect(globalCss).toMatch(/#root\s*\{[^}]*max-width:\s*100vw;[^}]*overflow:\s*hidden;/s);
    expect(studio).toMatch(/\.configurator-workspace\s*\{[^}]*width:\s*100%;[^}]*min-width:\s*0;[^}]*max-width:\s*100vw;/s);
    expect(studio).toMatch(/\.configurator-workspace\s*>\s*\*\s*\{[^}]*min-width:\s*0;/s);
  });

  it('supports a zoomed canvas and a separately scrollable inspector with visible scrollbars', () => {
    expect(studio).toMatch(/\.configurator-preview\s*\{[^}]*overflow:\s*auto;/s);
    expect(studio).toMatch(/\.inspector-body\s*\{[^}]*overflow-y:\s*auto;/s);
    expect(globalCss).toMatch(/\.configurator-scroll-area\s*\{[^}]*scrollbar-width:\s*thin;/s);
    expect(globalCss).toMatch(/\.configurator-scroll-area::-webkit-scrollbar\s*\{[^}]*display:\s*block;[^}]*width:\s*8px;/s);
  });

  it('stacks the inspector only on narrow displays and keeps both columns on tablets', () => {
    expect(studio).toMatch(/\.configurator-workspace\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)\s+clamp\(/s);
    expect(studio).toMatch(/@media \(max-width: 720px\)[\s\S]+?\.configurator-workspace\s*\{[^}]*grid-template-columns:\s*1fr;/u);
  });
});
