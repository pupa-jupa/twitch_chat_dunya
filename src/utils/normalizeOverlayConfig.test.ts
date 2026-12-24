import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, type OverlayConfig } from '../types/chat';
import { CONFIG_ENUMS } from '../types/configEnums';
import { normalizeCssColor, normalizeOverlayConfig } from './normalizeOverlayConfig';

describe('imported and stored overlay config', () => {
  it('migrates only the unused legacy cat moderator default and keeps explicit colors intact', () => {
    const legacy = { layoutTemplate: 'catBubble', enableModStyles: true, highlightMods: false, modHighlightColor: '#001f0d' };
    const migrated = normalizeOverlayConfig(legacy);
    expect(migrated.modHighlightColor).toBe('#ff682e');
    expect(normalizeOverlayConfig(migrated)).toEqual(migrated);
    expect(normalizeOverlayConfig({ ...legacy, highlightMods: true }).modHighlightColor).toBe('#001f0d');
    expect(normalizeOverlayConfig({ ...legacy, modHighlightColor: '#123abc' }).modHighlightColor).toBe('#123abc');
    expect(normalizeOverlayConfig({ ...legacy, broadcasterHighlightColor: '#ff682e' }).modHighlightColor).toBe('#001f0d');
    expect(normalizeOverlayConfig({ modHighlightColor: '#001f0d' }, migrated).modHighlightColor).toBe('#001f0d');
  });

  it('makes malformed text stable across URL encoding and rejects broken asset paths', () => {
    const config = normalizeOverlayConfig({ fontFamily: 'A\uD800B', linkReplacement: '🙂\uDC00', bubbleSkinCustomUrl: 'x\uDFFF.png' });
    expect(config).toMatchObject({ fontFamily: 'A�B', linkReplacement: '🙂�', bubbleSkinCustomUrl: '' });
    expect(normalizeOverlayConfig(config)).toEqual(config);
  });

  it('ignores a mistyped partial layer order and never splits a Unicode character at the text limit', () => {
    const base = { ...DEFAULT_CONFIG, kikuSceneLayerOrder: 'frame,chat' };
    const config = normalizeOverlayConfig({ kikuSceneLayerOrder: null, linkReplacement: 'x'.repeat(999) + '🙂' }, base);
    expect(config.kikuSceneLayerOrder).toBe(base.kikuSceneLayerOrder);
    expect(config.linkReplacement).toBe('x'.repeat(999));
  });

  it.each([null, [], 12, 'wrong', true])('recovers a non-object root: %j', input => {
    expect(normalizeOverlayConfig(input)).toEqual(DEFAULT_CONFIG);
  });

  it('rejects null, wrong types, non-finite numbers, unknown fields and prototype keys', () => {
    const config = normalizeOverlayConfig(JSON.parse('{"chatAnchor":null,"messageBg":null,"hideBots":"false","maxMessages":null,"unknown":12,"__proto__":{"polluted":true}}'));
    expect(config.chatAnchor).toBe('bottom-left');
    expect(config.messageBg).toBe('#1a1a2e');
    expect(config.hideBots).toBe(true);
    expect(config.maxMessages).toBe(15);
    expect(config).not.toHaveProperty('unknown');
    expect(config).not.toHaveProperty('polluted');
    expect(normalizeOverlayConfig({ fontSize: Infinity }).fontSize).toBe(16);
  });

  it('merges a partial import into a valid base and preserves fractional values', () => {
    const config = normalizeOverlayConfig({ fontSize: 14.5 }, { ...DEFAULT_CONFIG, channel: 'twitchdev', usernameFontSize: 7.75 });
    expect(config.channel).toBe('twitchdev');
    expect(config.fontSize).toBe(14.5);
    expect(config.usernameFontSize).toBe(7.75);
  });

  it('keeps a stored generated data image and rejects unsupported asset URLs', () => {
    const url = 'data:image/webp;base64,UklGRg==';
    expect(normalizeOverlayConfig({ bubbleSkinCustomUrl: url }).bubbleSkinCustomUrl).toBe(url);
    expect(normalizeOverlayConfig({ bubbleSkinCustomUrl: 'javascript:alert(1)' }).bubbleSkinCustomUrl).toBe('');
    expect(normalizeOverlayConfig({ bubbleSkinCustomUrl: 'https://example.com/a.webp"' }).bubbleSkinCustomUrl).toBe('');
  });

  it('bounds stored offsets and reports the current configuration version', () => {
    const config = normalizeOverlayConfig({ bubbleSkinOffsetX: -1e20, configVersion: 1, messageGap: -30 });
    expect(config.bubbleSkinOffsetX).toBe(-10000);
    expect(config.messageGap).toBe(0);
    expect(config.configVersion).toBe(3);
  });
});

describe('CSS colors at the configuration boundary', () => {
  it('keeps the fallback for a long malformed color without losing the rest of the import', () => {
    const parsed = normalizeOverlayConfig({ textColor: 'rgb(' + '1'.repeat(32000) + '!)', channel: 'viewer' });
    expect(parsed).toMatchObject({ textColor: DEFAULT_CONFIG.textColor, channel: 'viewer' });
  });

  it.each([
    ['#abc', '#aabbcc'], ['#112233', '#112233'],
    ['rgba(255,255,255,0.16)', 'rgba(255,255,255,0.16)'],
    ['hsl(120 50% 40% / 0.8)', 'hsl(120 50% 40% / 0.8)'],
    ['transparent', 'transparent'], ['not-a-color', null], ['rgb(2)', null],
    ['url(https://example.com)', null],
    ['rgb(1deg 2 3)', null], ['hsl(120 50 40)', 'hsl(120 50 40)'],
    ['hsl(120, 50, 40)', null],
    ['hsl(.5turn 1% 2% / 50%)', 'hsl(.5turn 1% 2% / 50%)'],
    ['rgb(1,2,3,4,5)', null], ['hsl(30deg 50% 50% / 1 / 1)', null],
    ['rgb(1 2 3 0.5)', null], ['rgb(1,2,3 / 0.5)', null],
  ])('normalizes %s', (input, expected) => {
    expect(normalizeCssColor(input)).toBe(expected);
  });
});

it('accepts every declared enum and retains the existing value for an unknown or omitted option', () => {
  for (const [name, choices] of Object.entries(CONFIG_ENUMS)) {
    const key = name as keyof typeof CONFIG_ENUMS;
    expect(new Set<string>(choices).size, key).toBe(choices.length);
    expect(choices as readonly string[], key).toContain(DEFAULT_CONFIG[key]);
    for (const value of choices) expect(normalizeOverlayConfig({ [key]: value })[key], key).toBe(value);
    const alternate = choices.find(value => value !== DEFAULT_CONFIG[key])!;
    const base: OverlayConfig = { ...DEFAULT_CONFIG, [key]: alternate };
    expect(normalizeOverlayConfig({}, base)[key], key).toBe(alternate);
    expect(normalizeOverlayConfig({ [key]: '__unsupported_option__' }, base)[key], key).toBe(alternate);
  }
});
