import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG } from '../types/chat';
import { normalizeOverlayConfig } from './normalizeOverlayConfig';
import { parseConfigFromSearch } from '../components/OverlayPage';
import { buildOverlayUrl } from './overlayUrl';
import { resolveEffectiveOverlayConfig } from './kikuPreset';
import * as composition from './kikuComposition';

describe('Kiku editable composition coordinates', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => setTimeout(() => callback(16), 16));
    vi.stubGlobal('cancelAnimationFrame', clearTimeout);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('supports an independent flower offset without changing the message or paw', () => {
    expect(composition.KIKU_EDIT_TARGETS.some(target => target.id === 'flower')).toBe(true);
    expect(composition.getKikuTargetPatch(DEFAULT_CONFIG, 'flower', 35, -12)).toEqual({ kikuFlowerOffsetX: 35, kikuFlowerOffsetY: -12 });
    const config = normalizeOverlayConfig({ theme: 'kiku', kikuFlowerOffsetX: 999, kikuFlowerOffsetY: -12 });
    expect(config).toMatchObject({ kikuFlowerOffsetX: 200, kikuFlowerOffsetY: -12, kikuBodyOffsetX: 0, kikuPawOffsetY: 0 });
    expect(parseConfigFromSearch(new URL(buildOverlayUrl('file:///C:/OBS/index.html', config)).search))
      .toMatchObject({ kikuFlowerOffsetX: 200, kikuFlowerOffsetY: -12 });
  });
  it('captures one pointer and stops updating on cancel or cleanup', () => {
    const events = new EventTarget();
    const patches: unknown[] = [];
    const released: number[] = [];
    const owner = { setPointerCapture: (_id: number) => {}, releasePointerCapture: (id: number) => { released.push(id); }, hasPointerCapture: (_id: number) => true };
    const cleanup = composition.startKikuCompositionDrag(events, owner, { pointerId: 7, clientX: 100, clientY: 200 }, { a: .5, b: 0, c: 0, d: .5 }, DEFAULT_CONFIG, 'body', patch => patches.push(patch));
    const dispatch = (type: string, pointerId: number, clientX = 110, clientY = 215) => events.dispatchEvent(Object.assign(new Event(type), { pointerId, clientX, clientY }));
    dispatch('pointermove', 8);
    expect(patches).toEqual([]);
    dispatch('pointermove', 7);
    vi.advanceTimersByTime(16);
    expect(patches).toEqual([{ kikuBodyOffsetX: 20, kikuBodyOffsetY: 30 }]);
    dispatch('pointermove', 7, 120, 225);
    dispatch('pointercancel', 7);
    dispatch('pointermove', 7, 200, 300);
    cleanup();
    vi.advanceTimersByTime(16);
    expect(patches).toHaveLength(1);
    expect(released).toEqual([7]);
  });
  it('ends an older handle drag before starting another component drag', () => {
    const events = new EventTarget();
    const patches: unknown[] = [];
    const owner = { setPointerCapture: (_id: number) => {}, releasePointerCapture: (_id: number) => {}, hasPointerCapture: (_id: number) => true };
    const matrix = { a: 1, b: 0, c: 0, d: 1 };
    const first = composition.startKikuCompositionDrag(events, owner, { pointerId: 1, clientX: 0, clientY: 0 }, matrix, DEFAULT_CONFIG, 'body', patch => patches.push(patch));
    const second = composition.startKikuCompositionDrag(events, owner, { pointerId: 2, clientX: 0, clientY: 0 }, matrix, DEFAULT_CONFIG, 'paw', patch => patches.push(patch));
    events.dispatchEvent(Object.assign(new Event('pointermove'), { pointerId: 1, clientX: 12, clientY: 8 }));
    events.dispatchEvent(Object.assign(new Event('pointermove'), { pointerId: 2, clientX: 4, clientY: 3 }));
    vi.advanceTimersByTime(16);
    expect(patches).toEqual([{ kikuPawOffsetX: 4, kikuPawOffsetY: 3 }]);
    first(); second();
  });
  it('preserves source coordinates through preview, room, and nested SVG scaling', () => {
    expect(composition.getKikuLocalDelta(12, -8, { a: 0.25, b: 0, c: 0, d: 0.25 })).toEqual({ x: 48, y: -32 });
    expect(composition.getKikuLocalDelta(12, -8, { a: 0.5, b: 0, c: 0, d: 0.5 })).toEqual({ x: 24, y: -16 });
    expect(composition.getKikuLocalDelta(10, 20, { a: 0, b: 1, c: -1, d: 0 })).toEqual({ x: 20, y: -10 });
  });

  it('inverts reflected and sheared screen axes, with a screen fallback for singular matrices', () => {
    const factors = [-1, -.25, 0, .25, 1];
    for (const a of factors) for (const b of factors) for (const c of factors) for (const d of factors) {
      const matrix = { a, b, c, d };
      for (const [x, y] of [[5, -3], [-7, 9]]) {
        const sx = a * x + c * y, sy = b * x + d * y;
        expect(composition.getKikuLocalDelta(sx, sy, matrix), JSON.stringify(matrix)).toEqual(
          a * d === b * c ? { x: sx, y: sy } : { x, y },
        );
      }
    }
  });

  it('resets only the selected component and bounds keyboard or pointer updates', () => {
    const config = { ...DEFAULT_CONFIG, kikuBodyOffsetX: 40, kikuBodyOffsetY: -12, kikuPawOffsetX: 8 };
    expect(composition.getKikuResetPatch('body')).toEqual({ kikuBodyOffsetX: 0, kikuBodyOffsetY: 0 });
    expect(composition.getKikuTargetPatch(config, 'body', 1000, -1000)).toEqual({ kikuBodyOffsetX: 200, kikuBodyOffsetY: -200 });
    expect(config.kikuPawOffsetX).toBe(8);
    expect(composition.getKikuTargetAvailability('frame', 'transparent')).toBe(true);
    expect(composition.getKikuTargetAvailability('frame', 'room')).toBe(false);
    expect(composition.getKikuTargetAvailability('frame', 'bubbles')).toBe(false);
    expect(composition.getKikuTargetAvailability('chat', 'room')).toBe(true);
  });

  it('normalizes and round trips all composition offsets through the OBS URL', () => {
    const input = { ...DEFAULT_CONFIG, theme: 'kiku' as const, kikuFrameOffsetX: -24, kikuChatOffsetY: 42, kikuNameplateOffsetX: 15, kikuBodyOffsetY: -12, kikuRoleMarkerOffsetX: 7, kikuPawOffsetY: 8 };
    const normalized = normalizeOverlayConfig(input);
    const roundtrip = parseConfigFromSearch(new URL(buildOverlayUrl('https://example.test/', normalized)).search);
    expect(roundtrip).toMatchObject({ kikuFrameOffsetX: -24, kikuChatOffsetY: 42, kikuNameplateOffsetX: 15, kikuBodyOffsetY: -12, kikuRoleMarkerOffsetX: 7, kikuPawOffsetY: 8 });
    expect(normalizeOverlayConfig({ kikuFrameOffsetX: -99999, kikuChatOffsetY: 99999, kikuBodyOffsetX: Infinity, kikuPawOffsetY: -99999 })).toMatchObject({ kikuFrameOffsetX: -2000, kikuChatOffsetY: 1000, kikuBodyOffsetX: 0, kikuPawOffsetY: -200 });
  });

  it('keeps supported effects editable while retaining artist geometry defaults', () => {
    const config = resolveEffectiveOverlayConfig({ ...DEFAULT_CONFIG, theme: 'kiku', textGlowIntensity: 0, messageTextOpacity: 45, messageTextStrokeWidth: 1.5, messageTextStrokeColor: '#000000', textAlign: 'right', nicknameGradient: true, usernameGradientEnd: '#ff007f', enableShimmer: true, enableSubStyles: true, enableBitsStyles: true, eventLabelMode: 'icon' });
    expect(config).toMatchObject({ textGlowIntensity: 0, messageTextOpacity: 45, messageTextStrokeWidth: 1.5, textAlign: 'right', nicknameGradient: true, enableShimmer: true, enableSubStyles: true, enableBitsStyles: true, eventLabelMode: 'icon', fontFamily: 'Comfortaa', messageBorderRadius: 24 });
  });
});
