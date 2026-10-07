import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, type OverlayConfig } from '../types/chat';
import * as kikuPreset from './kikuPreset';

describe('Kiku configurator controls', () => {
  it('keeps the emote-only multiplier inside the actual card capacity', () => {
    expect(kikuPreset.resolveEffectiveOverlayConfig({ ...DEFAULT_CONFIG, theme: 'kiku', emoteSize: 24, emoteOnlyScale: 3 }).emoteOnlyScale).toBe(1.75);
    expect(kikuPreset.resolveEffectiveOverlayConfig({ ...DEFAULT_CONFIG, theme: 'kiku', emoteSize: 14, emoteOnlyScale: 3 }).emoteOnlyScale).toBe(3);
  });
  it('switches scene mode with matching preview dimensions', () => {
    const applySceneMode = (kikuPreset as unknown as {
      applyKikuSceneMode?: (config: OverlayConfig, mode: 'transparent' | 'room' | 'bubbles') => OverlayConfig;
    }).applyKikuSceneMode;

    expect(typeof applySceneMode).toBe('function');

    const base = { ...DEFAULT_CONFIG, theme: 'kiku' as const };
    expect(applySceneMode!(base, 'room')).toMatchObject({
      kikuSceneMode: 'room',
      previewCanvasWidth: 1920,
      previewCanvasHeight: 1080,
    });
    expect(applySceneMode!(base, 'transparent')).toMatchObject({
      kikuSceneMode: 'transparent',
      previewCanvasWidth: 950,
      previewCanvasHeight: 790,
    });
    expect(applySceneMode!(base, 'bubbles')).toMatchObject({
      kikuSceneMode: 'bubbles',
      previewCanvasWidth: 500,
      previewCanvasHeight: 790,
    });
  });

  it('supports shrinking and expanding the Kiku nameplate around its original width', () => {
    const resolve = (kikuPreset as unknown as {
      resolveEffectiveOverlayConfig?: (config: OverlayConfig) => OverlayConfig & { kikuNameplateWidth: number };
    }).resolveEffectiveOverlayConfig;

    expect(typeof resolve).toBe('function');
    expect(kikuPreset.KIKU_THEME_VALUES).toMatchObject({ kikuNameplateWidth: 78 });

    const base = { ...DEFAULT_CONFIG, theme: 'kiku' as const, kikuNameplateWidth: 78 } as OverlayConfig;
    expect(resolve!({ ...base, kikuNameplateWidth: 60 } as OverlayConfig).kikuNameplateWidth).toBe(60);
    expect(resolve!({ ...base, kikuNameplateWidth: 180 } as OverlayConfig).kikuNameplateWidth).toBe(180);
    expect(resolve!({ ...base, kikuNameplateWidth: 20 } as OverlayConfig).kikuNameplateWidth).toBe(60);
    expect(resolve!({ ...base, kikuNameplateWidth: 240 } as OverlayConfig).kikuNameplateWidth).toBe(180);
    expect(resolve!({ ...base, kikuNameplateWidth: Number.NaN } as OverlayConfig).kikuNameplateWidth).toBe(78);
  });

  it('allows larger Kiku username text while keeping invalid values safe', () => {
    const resolve = (kikuPreset as unknown as {
      resolveEffectiveOverlayConfig?: (config: OverlayConfig) => OverlayConfig;
    }).resolveEffectiveOverlayConfig;

    expect(typeof resolve).toBe('function');

    const base = { ...DEFAULT_CONFIG, theme: 'kiku' as const, usernameFontSize: 7.75 } as OverlayConfig;
    expect(resolve!({ ...base, usernameFontSize: 18 }).usernameFontSize).toBe(18);
    expect(resolve!({ ...base, usernameFontSize: 24 }).usernameFontSize).toBe(18);
    expect(resolve!({ ...base, usernameFontSize: 4 }).usernameFontSize).toBe(6);
    expect(resolve!({ ...base, usernameFontSize: Number.NaN }).usernameFontSize).toBe(7.75);
  });
});
