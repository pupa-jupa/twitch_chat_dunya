import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG } from '../types/chat';
import { ConfiguratorV2, KikuSettings } from './ConfiguratorV2';

afterEach(() => vi.unstubAllGlobals());

describe('configurator rendered accessibility', () => {
  it.each(['appearance', 'text', 'chat', 'palette', 'effects', 'layout'] as const)('labels Kiku controls on the %s page', page => {
    const html = renderToStaticMarkup(<KikuSettings page={page} config={{ ...DEFAULT_CONFIG, theme: 'kiku' }} onUpdate={() => {}} onSceneModeChange={() => {}} />);
    const inputs = html.match(/<input\b[^>]*>/gu) ?? [];
    if (page !== 'layout') expect(inputs.length).toBeGreaterThan(0);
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
    expect(html).toMatch(/<input[^>]*aria-label="Twitch канал"/u);
    const buttons = Array.from(html.matchAll(/<button([^>]*)>(.*?)<\/button>/gu), match => ({
      name: match[2].replace(/<[^>]*>/gu, ''), pressed: match[1].includes('aria-pressed="true"'),
    }));
    for (const name of ['Демо', 'Вид', 'Котики', 'По очереди']) expect(buttons).toContainEqual({ name, pressed: true });
    for (const name of ['Kiku', 'Живой', 'Справа', 'Слева']) expect(buttons).toContainEqual({ name, pressed: false });
  });
});
