import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { configuratorConfigReducer, createEditorState, initialConfig } from '../utils/configuratorModel';
import { readSavedConfiguratorState } from '../utils/configuratorPersistence';
import { resolveEffectiveOverlayConfig } from '../utils/overlayConfigTools';
import { buildOverlayUrl } from '../utils/overlayUrl';
import { CatSettingsPanel } from './CatSettingsPanel';
import { ChatMessageItem } from './ChatMessage';
import { DEMO_MESSAGES } from './DemoMessages';
import { parseConfigFromSearch } from './OverlayPage';

function card(config = initialConfig('cats'), visible = true, message = DEMO_MESSAGES[0]) {
  return renderToStaticMarkup(
    <ChatMessageItem config={config} message={message} documentVisible={visible} />
  );
}

describe('cat motion', () => {
  it('offers blink timing only while blinking is enabled, independently from head and bubble movement', () => {
    const panel = (catBlink: boolean) => renderToStaticMarkup(
      <CatSettingsPanel page="appearance" config={{ ...initialConfig('cats'), catBlink }}
        update={() => {}} patch={() => {}} delayAssetUrl={() => {}} flushAssetUrl={() => {}} />
    );
    const on = panel(true);
    expect(on).toContain('Интервал моргания');
    expect(on).toContain('Длительность моргания');
    expect(on).toContain('aria-label="Движение взгляда"');
    const off = panel(false);
    expect(off).not.toContain('Интервал моргания');
    expect(off).toContain('Размах покачивания головы');
    expect(off).toContain('Скорость покачивания облачков');
  });

  it('applies independent settings from partial JSON through storage and the OBS link', () => {
    const input = {
      catBlink: false, catGaze: true, catBlinkInterval: 4.5, catBlinkDuration: 150,
      catHeadSpeed: 150, catHeadAmplitude: 0, catBubbleSpeed: 50, catBubbleAmplitude: 125,
    };
    const state = configuratorConfigReducer(createEditorState(), { type: 'import', input });
    const saved = readSavedConfiguratorState({ getItem: () => JSON.stringify(state) });
    const url = buildOverlayUrl('file:///chat.html', resolveEffectiveOverlayConfig(saved!.config));
    const config = parseConfigFromSearch(new URL(url).search);
    expect(config).toMatchObject(input);
    const row = card(config);
    expect(row).toContain('data-floating="true"');
    expect(row).toContain('data-blink="false"');
    expect(row).toContain('data-gaze="true"');
    expect(row).toContain('data-head-motion="false"');
    expect(row).toContain('data-bubble-motion="true"');
    expect(row).toContain('--cat-head-speed:1.5');
    expect(row).toContain('--cat-bubble-speed:0.5');
    expect(row).toContain('--cat-bubble-amplitude:1.25');
  });

  it.each([[1, 280], [7, 280], [30, 280], [1, 400], [30, 100]])(
    'at a %s s interval keeps a %s ms blink and different phases', (catBlinkInterval, catBlinkDuration) => {
      const config = {
        ...initialConfig('cats'), catBlinkInterval, catBlinkDuration, catGaze: false, catHeadAmplitude: 75, catBubbleAmplitude: 0,
      };
      const row = card(config);
      expect(row).toContain('data-blink="true"');
      expect(row).toContain('data-gaze="false"');
      expect(row).toContain('data-head-motion="true"');
      expect(row).toContain('data-bubble-motion="false"');
      expect(row).toContain('--cat-head-amplitude:0.75');
      expect(row).toContain(`--cat-blink-interval:${catBlinkInterval}s`);
      const half = Number(/--cat-blink-half:([\d.]+)%/u.exec(row)?.[1]);
      expect(2 * half / 100 * catBlinkInterval * 1000).toBeCloseTo(catBlinkDuration);
      const second = card(config, true, DEMO_MESSAGES[1]);
      const delay = (html: string) => /--cat-blink-delay:([-\d.]+)s/u.exec(html)![1];
      expect(delay(row)).not.toBe(delay(second));
    },
  );

  it('honors the old master switch, reduced motion and a hidden document', () => {
    const legacy = parseConfigFromSearch('?layoutTemplate=catBubble&catFloat=0');
    expect(card(legacy)).toContain('data-floating="false"');
    expect(legacy).toMatchObject({ catBlinkInterval: 7, catBlinkDuration: 280, catHeadAmplitude: 100, catBubbleAmplitude: 100 });
    const enabled = { ...legacy, catFloat: true };
    expect(card(enabled)).toContain('data-floating="true"');
    expect(card(enabled, false)).toContain('data-floating="false"');
    expect(card({ ...enabled, reducedMotion: true })).toContain('data-floating="false"');
  });

  it('bounds intervals, duration, speeds and amplitudes in an OBS link', () => {
    expect(parseConfigFromSearch('?layoutTemplate=catBubble&catBlinkInterval=0&catBlinkDuration=2000' +
      '&catHeadSpeed=0&catHeadAmplitude=-1&catBubbleSpeed=400&catBubbleAmplitude=300'))
      .toMatchObject({ catBlinkInterval: 1, catBlinkDuration: 400, catHeadSpeed: 25, catHeadAmplitude: 0,
        catBubbleSpeed: 300, catBubbleAmplitude: 200 });
  });
});
