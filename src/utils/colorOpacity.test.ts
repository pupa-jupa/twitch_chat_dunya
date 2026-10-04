import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../types/chat';
import { hexToRgba } from './messageStyleEngine';
import { getFrameStyle } from './overlayConfigTools';

describe('CSS color opacity', () => {
  it('expands a short hex color before applying opacity', () => {
    expect(hexToRgba('#fff', 0.5)).toBe('rgba(255,255,255,0.5)');
  });
  it('preserves named and HSL colors for translucent backgrounds', () => {
    expect(hexToRgba('red', 0.5)).toBe('color-mix(in srgb, red 50%, transparent)');
    expect(hexToRgba('hsl(120 50% 40%)', 0.8)).toBe('color-mix(in srgb, hsl(120 50% 40%) 80%, transparent)');
  });
  it('applies configured opacity to an RGBA frame color without replacing it with black', () => {
    const frame = getFrameStyle({ ...DEFAULT_CONFIG, chatFrameStyle: 'solid', chatFrameBg: 'rgba(255,0,0,0.4)', chatFrameOpacity: 50 });
    expect(frame.background).toBe('color-mix(in srgb, rgba(255,0,0,0.4) 50%, transparent)');
  });
});
