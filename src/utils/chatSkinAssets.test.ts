import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, type OverlayConfig } from '../types/chat';
import {
  applyVisualAssetPack,
  getBubbleSkinStyle,
  getBubbleSkinUrl,
  getChatFrameDecorationStyle,
  getChatFrameDecorationUrl,
  getMessageDecorationStyle,
  getMessageDecorationUrl,
} from './chatSkinAssets';

function makeConfig(overrides: Partial<OverlayConfig> = {}): OverlayConfig {
  return { ...DEFAULT_CONFIG, ...overrides };
}

describe('chat skin assets', () => {
  it('applies a visual asset pack across message, bubble, and chat frame assets', () => {
    const next = applyVisualAssetPack(makeConfig(), 'vibe');

    expect(next.visualAssetPack).toBe('vibe');
    expect(next.messageDecorationPreset).toBe('vibeWave');
    expect(next.bubbleSkinPreset).toBe('vibeWave');
    expect(next.chatFrameDecorationPreset).toBe('vibeRibbon');
    expect(next.messageDecorationPosition).toBe('right');
  });

  it.each([
    ['porcelainTea', 'porcelain-tea'], ['moonlitLinen', 'moonlit-linen'], ['sageGlass', 'sage-glass'],
    ['velvetPearl', 'velvet-pearl'], ['auroraLoft', 'aurora-loft'], ['sterileBroadcast', 'sterile-broadcast'],
  ] as const)('preserves the three asset paths and resets drag offsets for %s', (pack, directory) => {
    const next = applyVisualAssetPack(makeConfig({
      messageDecorationOffsetX: 9,
      bubbleSkinOffsetX: 8,
      chatFrameDecorationOffsetX: 7,
    }), pack);

    expect(next.visualAssetPack).toBe(pack);
    expect(next.messageDecorationPreset).toBe('custom');
    expect(next.bubbleSkinPreset).toBe('custom');
    expect(next.chatFrameDecorationPreset).toBe('custom');
    expect(getMessageDecorationUrl(next)).toContain(`${directory}/message-ornament`);
    expect(getBubbleSkinUrl(next)).toContain(`${directory}/bubble-skin`);
    expect(getChatFrameDecorationUrl(next)).toContain(`${directory}/corner-cluster`);
    expect(next.messageDecorationOffsetX).toBe(0);
    expect(next.bubbleSkinOffsetX).toBe(0);
    expect(next.chatFrameDecorationOffsetX).toBe(0);
  });

  it('keeps generated visual packs visible while preserving message readability', () => {
    const next = applyVisualAssetPack(makeConfig(), 'porcelainTea');

    expect(next.bubbleSkinOpacity).toBeGreaterThanOrEqual(60);
    expect(next.bubbleSkinOpacity).toBeLessThanOrEqual(78);
    expect(next.bubbleSkinOutset).toBeGreaterThanOrEqual(8);
    expect(next.messageDecorationSize).toBeLessThanOrEqual(52);
    expect(next.messageDecorationOpacity).toBeLessThanOrEqual(75);
  });

  it('applies sterile broadcast assets as small, low-opacity custom chrome', () => {
    const next = applyVisualAssetPack(makeConfig({
      messageDecorationOffsetX: 8,
      bubbleSkinOffsetY: 5,
      chatFrameDecorationOffsetY: -4,
    }), 'sterileBroadcast');

    expect(next.visualAssetPack).toBe('sterileBroadcast');
    expect(next.messageDecorationPreset).toBe('custom');
    expect(next.bubbleSkinPreset).toBe('custom');
    expect(next.chatFrameDecorationPreset).toBe('custom');
    expect(getMessageDecorationUrl(next)).toContain('sterile-broadcast/message-ornament');
    expect(getBubbleSkinUrl(next)).toContain('sterile-broadcast/bubble-skin');
    expect(getChatFrameDecorationUrl(next)).toContain('sterile-broadcast/corner-cluster');
    expect(next.messageDecorationSize).toBeLessThanOrEqual(36);
    expect(next.chatFrameDecorationOpacity).toBeLessThanOrEqual(38);
    expect(next.messageDecorationOffsetX).toBe(0);
    expect(next.bubbleSkinOffsetY).toBe(0);
    expect(next.chatFrameDecorationOffsetY).toBe(0);
  });

  it('resets asset presets when switching the visual pack off', () => {
    const packed = applyVisualAssetPack(makeConfig(), 'botanical');
    const next = applyVisualAssetPack(packed, 'none');

    expect(next.visualAssetPack).toBe('none');
    expect(next.messageDecorationPreset).toBe('none');
    expect(next.bubbleSkinPreset).toBe('none');
    expect(next.chatFrameDecorationPreset).toBe('none');
  });

  it('resolves generated preset assets and custom asset URLs', () => {
    const presetConfig = makeConfig({
      messageDecorationPreset: 'cozyMug',
      bubbleSkinPreset: 'neutralLinen',
      chatFrameDecorationPreset: 'pearlDots',
    });

    expect(getMessageDecorationUrl(presetConfig)).toContain('message-cozy-mug');
    expect(getBubbleSkinUrl(presetConfig)).toBeNull();
    expect(getChatFrameDecorationUrl(presetConfig)).toContain('frame-pearl-dots');

    const customConfig = makeConfig({
      bubbleSkinPreset: 'custom',
      bubbleSkinCustomUrl: ' https://example.com/bubble.webp ',
      messageDecorationPreset: 'custom',
      messageDecorationCustomUrl: ' data:image/webp;base64,abc ',
    });
    expect(getMessageDecorationUrl(customConfig)).toBe('data:image/webp;base64,abc');
    expect(getBubbleSkinUrl(customConfig)).toBe('https://example.com/bubble.webp');
  });

  it('uses scalable CSS bubble preset styles instead of stretching raster frames', () => {
    const config = makeConfig({
      bubbleSkinPreset: 'cozyMug',
      bubbleSkinOpacity: 82,
      bubbleSkinOutset: 8,
      messageDecorationPosition: 'bottom-right',
      messageDecorationSize: 72,
      messageDecorationOpacity: 70,
      chatFrameDecorationPosition: 'center-right',
      chatFrameDecorationSize: 180,
      chatFrameDecorationOpacity: 55,
    });

    expect(getMessageDecorationStyle(config)).toMatchObject({
      position: 'absolute',
      right: expect.any(Number),
      bottom: expect.any(Number),
      width: 72,
      opacity: 0.7,
    });
    expect(getBubbleSkinStyle(config)).toMatchObject({
      inset: -8,
      borderRadius: 'inherit',
      opacity: 0.82,
    });
    expect(getBubbleSkinStyle(config).objectFit).toBeUndefined();
    expect(getBubbleSkinStyle(config).boxShadow).toBeTruthy();
    expect(getChatFrameDecorationStyle(config)).toMatchObject({
      right: 0,
      top: '50%',
      width: 180,
      opacity: 0.55,
    });
  });

  it('renders custom bubble images as a full-surface scalable background layer', () => {
    const style = getBubbleSkinStyle(makeConfig({
      bubbleSkinPreset: 'custom',
      bubbleSkinCustomUrl: 'https://example.com/bubble.webp',
      bubbleSkinOutset: 5,
    }));

    expect(style).toMatchObject({
      inset: -5,
      backgroundImage: 'url("https://example.com/bubble.webp")',
      backgroundRepeat: 'no-repeat',
      backgroundPosition: 'center',
      backgroundSize: '100% 100%',
    });
    expect(style.borderImageSource).toBeUndefined();
    expect(style.objectFit).toBeUndefined();
  });

  it('returns null for bunnyEars decoration preset (rendered as SVG component)', () => {
    // bunnyEars MUST return null — the component renders <BunnyEarsSvg> directly,
    // NOT an <img> tag. If it returns a URL the render will try to load a broken image.
    const config = makeConfig({ messageDecorationPreset: 'bunnyEars' });
    expect(getMessageDecorationUrl(config)).toBeNull();
  });

  it('returns a trimmed URL for custom decoration preset', () => {
    const config = makeConfig({
      messageDecorationPreset: 'custom',
      messageDecorationCustomUrl: '  https://example.com/ears.png  ',
    });
    expect(getMessageDecorationUrl(config)).toBe('https://example.com/ears.png');
  });

  it('returns null for empty custom decoration URL', () => {
    const config = makeConfig({
      messageDecorationPreset: 'custom',
      messageDecorationCustomUrl: '   ',
    });
    expect(getMessageDecorationUrl(config)).toBeNull();
  });
});

describe('decoration z-index and draggable offset', () => {
  it('getMessageDecorationStyle uses zIndex 7 so decoration appears above .sms-badge (z-index 6)', () => {
    const style = getMessageDecorationStyle(makeConfig({
      messageDecorationPosition: 'left',
      messageDecorationSize: 56,
      messageDecorationOpacity: 86,
    }));
    expect(style.zIndex).toBe(7);
  });

  it('DEFAULT_CONFIG has messageDecorationOffsetX equal to 0', () => {
    expect(DEFAULT_CONFIG.messageDecorationOffsetX).toBe(0);
  });

  it('DEFAULT_CONFIG has messageDecorationOffsetY equal to 0', () => {
    expect(DEFAULT_CONFIG.messageDecorationOffsetY).toBe(0);
  });

  it('DEFAULT_CONFIG has bubble and frame drag offsets equal to 0', () => {
    expect(DEFAULT_CONFIG.bubbleSkinOffsetX).toBe(0);
    expect(DEFAULT_CONFIG.bubbleSkinOffsetY).toBe(0);
    expect(DEFAULT_CONFIG.chatFrameDecorationOffsetX).toBe(0);
    expect(DEFAULT_CONFIG.chatFrameDecorationOffsetY).toBe(0);
  });

  it('applies non-zero offsetX and offsetY to transform on top of base positioning', () => {
    const style = getMessageDecorationStyle(makeConfig({
      messageDecorationPosition: 'left',
      messageDecorationSize: 56,
      messageDecorationOpacity: 86,
      messageDecorationOffsetX: 20,
      messageDecorationOffsetY: -10,
    }));
    expect(style.transform).toContain('translate(20px, -10px)');
  });

  it('omits translate when both offsets are zero', () => {
    const style = getMessageDecorationStyle(makeConfig({
      messageDecorationPosition: 'right',
      messageDecorationSize: 56,
      messageDecorationOpacity: 86,
      messageDecorationOffsetX: 0,
      messageDecorationOffsetY: 0,
    }));
    // right position uses translateY(-50%) — zero offsets must not add translate(0px, 0px)
    expect(style.transform).not.toContain('translate(0px');
  });
});

describe('decoration horizontal mirroring for right-aligned SMS bubbles', () => {
  const base = { messageDecorationSize: 56, messageDecorationOpacity: 86 };

  it('mirrors left → right anchor when mirrorH=true', () => {
    const style = getMessageDecorationStyle(makeConfig({ ...base, messageDecorationPosition: 'left' }), true);
    expect(style.right).toBeDefined();
    expect(style.left).toBeUndefined();
  });

  it('mirrors right → left anchor when mirrorH=true', () => {
    const style = getMessageDecorationStyle(makeConfig({ ...base, messageDecorationPosition: 'right' }), true);
    expect(style.left).toBeDefined();
    expect(style.right).toBeUndefined();
  });

  it('mirrors top-left → top-right when mirrorH=true', () => {
    const style = getMessageDecorationStyle(makeConfig({ ...base, messageDecorationPosition: 'top-left' }), true);
    expect(style.right).toBeDefined();
    expect(style.left).toBeUndefined();
  });

  it('mirrors top-right → top-left when mirrorH=true', () => {
    const style = getMessageDecorationStyle(makeConfig({ ...base, messageDecorationPosition: 'top-right' }), true);
    expect(style.left).toBeDefined();
    expect(style.right).toBeUndefined();
  });

  it('mirrors bottom-left → bottom-right when mirrorH=true', () => {
    const style = getMessageDecorationStyle(makeConfig({ ...base, messageDecorationPosition: 'bottom-left' }), true);
    expect(style.right).toBeDefined();
    expect(style.left).toBeUndefined();
  });

  it('does NOT mirror when mirrorH is false (default)', () => {
    const style = getMessageDecorationStyle(makeConfig({ ...base, messageDecorationPosition: 'left' }), false);
    expect(style.left).toBeDefined();
    expect(style.right).toBeUndefined();
  });

  it('negates ox in translate when mirrorH=true so symmetric positions match', () => {
    // Left bubble dragged +20px right → ox=20.
    // Right bubble MUST use translate(-20px, oy) so both decorations are equidistant from their bubbles.
    const config = makeConfig({
      ...base,
      messageDecorationPosition: 'left',
      messageDecorationOffsetX: 20,
      messageDecorationOffsetY: 5,
    });
    const mirrored = getMessageDecorationStyle(config, true);
    expect(mirrored.transform).toContain('translate(-20px, 5px)');
  });

  it('oy is never negated on mirror — vertical drag stays visual-up/down', () => {
    const config = makeConfig({
      ...base,
      messageDecorationPosition: 'left',
      messageDecorationOffsetX: 0,
      messageDecorationOffsetY: 15,
    });
    const mirrored = getMessageDecorationStyle(config, true);
    expect(mirrored.transform).toContain('translate(0px, 15px)');
  });

  it('non-mirrored ox stays positive', () => {
    const config = makeConfig({
      ...base,
      messageDecorationPosition: 'left',
      messageDecorationOffsetX: 20,
      messageDecorationOffsetY: 0,
    });
    const normal = getMessageDecorationStyle(config, false);
    expect(normal.transform).toContain('translate(20px, 0px)');
  });

  it('mirrors bubble skin drag offsets for right-aligned SMS bubbles', () => {
    const config = makeConfig({
      bubbleSkinPreset: 'custom',
      bubbleSkinOutset: 5,
      bubbleSkinOffsetX: 18,
      bubbleSkinOffsetY: -6,
    });

    expect(getBubbleSkinStyle(config, false).transform).toContain('translate(18px, -6px)');
    expect(getBubbleSkinStyle(config, true).transform).toContain('translate(-18px, -6px)');
  });

  it('applies frame decoration offsets while preserving center translateY', () => {
    const style = getChatFrameDecorationStyle(makeConfig({
      chatFrameDecorationPosition: 'center-right',
      chatFrameDecorationOffsetX: -12,
      chatFrameDecorationOffsetY: 9,
    }));

    expect(style.transform).toContain('translateY(-50%)');
    expect(style.transform).toContain('translate(-12px, 9px)');
  });

  it('resets all drag offsets when switching visual asset packs', () => {
    const next = applyVisualAssetPack(makeConfig({
      messageDecorationOffsetX: 10,
      messageDecorationOffsetY: 11,
      bubbleSkinOffsetX: 12,
      bubbleSkinOffsetY: 13,
      chatFrameDecorationOffsetX: 14,
      chatFrameDecorationOffsetY: 15,
    }), 'cozy');

    expect(next.messageDecorationOffsetX).toBe(0);
    expect(next.messageDecorationOffsetY).toBe(0);
    expect(next.bubbleSkinOffsetX).toBe(0);
    expect(next.bubbleSkinOffsetY).toBe(0);
    expect(next.chatFrameDecorationOffsetX).toBe(0);
    expect(next.chatFrameDecorationOffsetY).toBe(0);
  });
});
