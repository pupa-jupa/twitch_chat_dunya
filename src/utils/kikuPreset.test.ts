import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../types/chat';
import * as kikuPreset from './kikuPreset';

describe('Kiku configurator controls', () => {
  it('keeps cosmetic locks separate from editable colors, motion, routing and asset data', () => {
    const config = Object.freeze({
      ...DEFAULT_CONFIG, theme: 'kiku' as const, channel: 'garden', textColor: '#123456',
      messageBg: '#987654', messageDecorationCustomUrl: 'file:///D:/garden/frame.png',
      nicknameGradient: true, reducedMotion: true, kikuFrameOffsetX: 3000,
      kikuFlowerOffsetX: 13.6, kikuFlowerOffsetY: -300, kikuBodyOffsetX: NaN,
    });
    const effective = kikuPreset.resolveEffectiveOverlayConfig(config);
    expect(Object.keys(effective)).toEqual(Object.keys(config));
    expect(effective).toMatchObject({
      channel: 'garden', textColor: '#123456', messageBg: '#d8dcf2',
      messageDecorationCustomUrl: '', nicknameGradient: true, reducedMotion: true,
      kikuFrameOffsetX: 2000, kikuFlowerOffsetX: 14, kikuFlowerOffsetY: -200, kikuBodyOffsetX: 0,
    });
    expect(config.messageDecorationCustomUrl).toBe('file:///D:/garden/frame.png');
    expect(config.kikuFlowerOffsetX).toBe(13.6);
    const outside = { ...config, theme: 'dark' as const };
    expect(kikuPreset.resolveEffectiveOverlayConfig(outside)).toBe(outside);
  });
  it('keeps the emote-only multiplier inside the actual card capacity', () => {
    expect(kikuPreset.resolveEffectiveOverlayConfig({ ...DEFAULT_CONFIG, theme: 'kiku', emoteSize: 24, emoteOnlyScale: 3 }).emoteOnlyScale).toBe(1.75);
    expect(kikuPreset.resolveEffectiveOverlayConfig({ ...DEFAULT_CONFIG, theme: 'kiku', emoteSize: 14, emoteOnlyScale: 3 }).emoteOnlyScale).toBe(3);
  });

  it.each([
    ['room', 1920, 1080], ['transparent', 950, 790], ['bubbles', 500, 790],
  ] as const)('keeps editor and overlay dimensions in sync for %s', (mode, width, height) => {
    const base = { ...DEFAULT_CONFIG, theme: 'kiku' as const };
    const expected = { kikuSceneMode: mode, previewCanvasWidth: width, previewCanvasHeight: height };
    expect(kikuPreset.applyKikuSceneMode(base, mode)).toMatchObject(expected);
    expect(kikuPreset.resolveEffectiveOverlayConfig({ ...base, kikuSceneMode: mode })).toMatchObject(expected);
  });

  it('uses the readable preset for new Kiku scenes and invalid style inputs', () => {
    const expected = { textColor: '#383653', customUsernameColor: '#642D49', kikuNameplateWidth: 136, usernameFontSize: 10.5, textGlowIntensity: 0 };
    expect(kikuPreset.KIKU_THEME_VALUES).toMatchObject(expected);
    expect(kikuPreset.resolveEffectiveOverlayConfig({
      ...DEFAULT_CONFIG, theme: 'kiku', textColor: '', customUsernameColor: 'invalid',
      usernameFontSize: NaN, kikuNameplateWidth: NaN, textGlowIntensity: NaN,
    })).toMatchObject(expected);
  });

  it.each([
    ['kikuNameplateWidth', 60, 60], ['kikuNameplateWidth', 180, 180],
    ['kikuNameplateWidth', 20, 60], ['kikuNameplateWidth', 240, 180],
    ['usernameFontSize', 18, 18], ['usernameFontSize', 24, 18], ['usernameFontSize', 4, 6],
  ] as const)('bounds %s from %s to %s', (key, value, expected) => {
    const config = kikuPreset.resolveEffectiveOverlayConfig({ ...DEFAULT_CONFIG, theme: 'kiku', [key]: value });
    expect(config[key]).toBe(expected);
  });
});
