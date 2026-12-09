import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');

function cssRule(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
  return css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`, 'u'))?.[1] ?? '';
}

describe('animation CPU limits', () => {
  it('runs default legendary and platinum effects for finite iterations', () => {
    const legendary = cssRule('.gift-legendary');
    const legendaryBorder = cssRule('.gift-legendary::before');
    const platinum = cssRule('.bits-platinum');

    expect(legendary).toMatch(/animation:[^;]+\s3;/u);
    expect(legendaryBorder).toMatch(/animation:[^;]+\s3;/u);
    // Three finite iterations; the accessibility opt-out must be able to win.
    expect(platinum).toMatch(/animation:\s*bitsShimmer 2s ease-in-out 3;/u);
    expect(`${legendary}${legendaryBorder}${platinum}`).not.toContain('infinite');
  });

  it('disables element and pseudo-element motion for the config override', () => {
    expect(css).toMatch(
      /\.message-reduced-motion,\s*\.message-reduced-motion \*,\s*\.message-reduced-motion::before,\s*\.message-reduced-motion::after,\s*\.message-reduced-motion \*::before,\s*\.message-reduced-motion \*::after\s*\{/u,
    );
  });

  it('does not let the OS preference override the explicit overlay setting', () => {
    expect(css).not.toContain('@media (prefers-reduced-motion: reduce)');
    expect(css).toContain('.message-reduced-motion');
  });
});
