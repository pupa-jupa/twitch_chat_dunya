import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG } from '../types/chat';
import { ConfiguratorV2, KikuSettings } from './ConfiguratorV2';

afterEach(() => vi.unstubAllGlobals());

describe('configurator rendered accessibility', () => {
  it('gives every Kiku slider and color input the visible field name', () => {
    const html = renderToStaticMarkup(<KikuSettings config={DEFAULT_CONFIG} onUpdate={() => {}} onSceneModeChange={() => {}} />);
    const inputs = html.match(/<input\b[^>]*>/gu) ?? [];
    expect(inputs.length).toBeGreaterThan(5);
    for (const input of inputs) {
      const labelledBy = input.match(/aria-labelledby="([^"]+)"/u)?.[1];
      const directLabel = input.match(/aria-label="([^"]+)"/u)?.[1];
      expect(labelledBy || directLabel, input).toBeTruthy();
      if (labelledBy) expect(html.includes(`id="${labelledBy}"`)).toBe(true);
    }
  });

  it('announces selected segmented options and names the channel input', () => {
    vi.stubGlobal('window', { location: { href: 'https://example.test/', search: '' } });
    const html = renderToStaticMarkup(<ConfiguratorV2 onLaunchOverlay={() => {}} />);
    expect(html).toMatch(/<input[^>]*aria-labelledby="[^"]+"[^>]*placeholder="например: xqc"/u);
    expect(html).toMatch(/<button[^>]*aria-pressed="true"[^>]*>Демо<\/button>/u);
    expect(html).toMatch(/<button[^>]*aria-pressed="true"[^>]*>Старт<\/button>/u);
    // The default config has not had the Clean recipe applied.
    expect(html).toMatch(/<button[^>]*aria-pressed="false"[^>]*>Clean OBS<\/button>/u);
  });
});
