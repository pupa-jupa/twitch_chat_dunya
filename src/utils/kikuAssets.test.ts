import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

describe('Kiku production artwork', () => {
  it('bundles the isolated artist room backdrop', () => {
    const assetPath = fileURLToPath(new URL('../assets/kiku/kiku-room.webp', import.meta.url));

    expect(existsSync(assetPath)).toBe(true);
    expect(statSync(assetPath).size).toBeGreaterThan(100_000);
  });

  it('bundles the original Illustrator chat overlay without reconstructed CSS art', () => {
    const assetPath = fileURLToPath(new URL('../assets/kiku/kiku-overlay-vectors.svg', import.meta.url));

    expect(existsSync(assetPath)).toBe(true);
    const svg = readFileSync(assetPath, 'utf8');
    expect(svg).toContain('viewBox="0 0 1920 1080"');
    expect(svg).not.toContain('<text');
    expect(svg).toContain('id="kiku-overlay-clip_1"');
    expect(svg).not.toMatch(/id="(?:clip|mask|image)_/);
    expect(svg).not.toContain('width="1553" height="1064"');
    expect(svg).not.toContain('width="1424" height="1047"');
    expect(svg.length).toBeGreaterThan(100_000);
  });

  it('bundles the artist message vectors without baked-in sample text', () => {
    const assetPath = fileURLToPath(new URL('../assets/kiku/kiku-message-vectors.svg', import.meta.url));

    expect(existsSync(assetPath)).toBe(true);
    const svg = readFileSync(assetPath, 'utf8');
    expect(svg).toContain('viewBox="0 0 1920 1080"');
    expect(svg).not.toContain('<text');
    expect(svg).not.toMatch(/id="image_(427|428|432|433|437|438)"/);
    expect(svg.length).toBeGreaterThan(250_000);
  });

  it('renders Kiku cards from build-time optimized assets without runtime SVG rewriting', () => {
    const componentPath = fileURLToPath(new URL('../components/KikuMessage.tsx', import.meta.url));
    const component = readFileSync(componentPath, 'utf8');
    const sourcePath = fileURLToPath(new URL('../assets/kiku/kiku-message-vectors.svg', import.meta.url));
    const optimizedPaths = [
      fileURLToPath(new URL('../assets/kiku/kiku-message-base.svg', import.meta.url)),
      fileURLToPath(new URL('../assets/kiku/kiku-message-paws.svg', import.meta.url)),
      fileURLToPath(new URL('../assets/kiku/kiku-message-flowers.svg', import.meta.url)),
    ];

    expect(component).toContain("import messageBaseUrl from '../assets/kiku/kiku-message-base.svg'");
    expect(component).toContain("import messagePawsUrl from '../assets/kiku/kiku-message-paws.svg'");
    expect(component).not.toContain('decodeSvgDataUrl');
    expect(component).not.toContain('createKikuVectorLayers');
    expect(optimizedPaths.every(existsSync)).toBe(true);
    expect(optimizedPaths.reduce((sum, path) => sum + statSync(path).size, 0))
      .toBeLessThan(statSync(sourcePath).size);
  });

  it('clips the full Illustrator artboard to the selected message template', () => {
    const cssPath = fileURLToPath(new URL('../index.css', import.meta.url));
    const css = readFileSync(cssPath, 'utf8');

    expect(css).toMatch(/\.kiku-message-vector\s*\{[^}]*overflow:\s*hidden;/s);
  });

  it('keeps message copy away from rounded edges and the right-side ornament', () => {
    const cssPath = fileURLToPath(new URL('../index.css', import.meta.url));
    const css = readFileSync(cssPath, 'utf8');

    expect(css).toMatch(/\.kiku-message-body\s*\{[^}]*padding:\s*2px 28px 3px;/s);
  });
});
