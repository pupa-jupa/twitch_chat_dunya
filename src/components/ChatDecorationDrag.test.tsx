// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG, type ChatMessage, type OverlayConfig } from '../types/chat';
import { ChatMessageItem } from './ChatMessage';
import { ChatOverlay } from './ChatOverlay';

const message: ChatMessage = {
  id: 'drag-message', username: 'alice', displayName: 'Alice', color: '#ffffff',
  message: 'Hello chat', badges: [], emotes: [], timestamp: 100,
  isSubscriber: false, isMod: false, isVip: false, isBroadcaster: false, isAction: false,
};
const base: OverlayConfig = {
  ...DEFAULT_CONFIG, hideAfter: 0, animationIn: 'none', animationOut: 'none',
  reducedMotion: true, enableParticles: false, showTimestamp: false,
  messageDecorationPreset: 'cozyMug', bubbleSkinPreset: 'cozyMug',
  chatFrameDecorationPreset: 'pearlDots',
  messageDecorationOffsetX: 7, messageDecorationOffsetY: -9,
  bubbleSkinOffsetX: 7, bubbleSkinOffsetY: -9,
  chatFrameDecorationOffsetX: 7, chatFrameDecorationOffsetY: -9,
};
type Asset = 'decoration' | 'css skin' | 'custom skin' | 'frame';
const assets: Asset[] = ['decoration', 'css skin', 'custom skin', 'frame'];
let container: HTMLDivElement;
let root: Root;
let patches: Partial<OverlayConfig>[];
let captures: Map<Element, Set<number>>;
let captureLog: Array<[string, Element, number]>;
const update = (patch: Partial<OverlayConfig>) => { patches.push(patch); };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => window.setTimeout(() => callback(16), 16));
  vi.stubGlobal('cancelAnimationFrame', (handle: number) => window.clearTimeout(handle));
  captures = new Map();
  captureLog = [];
  Object.defineProperty(Element.prototype, 'setPointerCapture', { configurable: true, value: function (this: Element, id: number) {
    const ids = captures.get(this) ?? new Set<number>();
    ids.add(id); captures.set(this, ids); captureLog.push(['set', this, id]);
  } });
  Object.defineProperty(Element.prototype, 'releasePointerCapture', { configurable: true, value: function (this: Element, id: number) {
    captures.get(this)?.delete(id); captureLog.push(['release', this, id]);
  } });
  Object.defineProperty(Element.prototype, 'hasPointerCapture', { configurable: true, value: function (this: Element, id: number) {
    return captures.get(this)?.has(id) ?? false;
  } });
  patches = [];
  container = document.createElement('div'); document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  for (const name of ['setPointerCapture', 'releasePointerCapture', 'hasPointerCapture']) Reflect.deleteProperty(Element.prototype, name);
  vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers();
});

async function render(asset: Asset, patch: Partial<OverlayConfig> = {}, enabled = true, scale = 0.5, onUpdate = update, username = message.username) {
  const config = { ...base, ...(asset === 'custom skin' ? {
    bubbleSkinPreset: 'custom' as const, bubbleSkinCustomUrl: 'https://example.com/frame.png',
  } : {}), ...patch };
  await act(async () => root.render(asset === 'frame'
    ? <ChatOverlay config={config} isPreview externalMessages={[]} onUpdateConfig={enabled ? onUpdate : undefined} previewScale={scale} />
    : <ChatMessageItem message={{ ...message, username }} config={config} onUpdateConfig={enabled ? onUpdate : undefined} previewScale={scale} />));
}
function element(asset: Asset) {
  const selector = asset === 'frame' ? '.chat-frame-decoration-asset'
    : asset === 'decoration' ? '.message-decoration-asset' : '.message-bubble-skin';
  const result = container.querySelector<HTMLElement>(selector);
  if (!result) throw new Error(`Missing ${asset}`);
  return result;
}
async function pointer(target: EventTarget, type: string, pointerId = 1, x = 100, y = 50, button = 0, advanceFrame = true) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button });
  Object.defineProperty(event, 'pointerId', { value: pointerId });
  await act(async () => { target.dispatchEvent(event); });
  if (advanceFrame && type === 'pointermove') await frame();
  return event;
}

async function frame() {
  await act(async () => vi.advanceTimersByTime(16));
}
function expected(asset: Asset, x: number, y: number): Partial<OverlayConfig> {
  if (asset === 'decoration') return { messageDecorationOffsetX: x, messageDecorationOffsetY: y };
  if (asset === 'frame') return { chatFrameDecorationOffsetX: x, chatFrameDecorationOffsetY: y };
  return { bubbleSkinOffsetX: x, bubbleSkinOffsetY: y };
}

describe.each(assets)('%s preview dragging', asset => {
  it('keeps drag offsets inside the range that survives export and reload', async () => {
    await render(asset, expected(asset, 9999, -9999));
    await pointer(element(asset), 'pointerdown');
    await pointer(window, 'pointermove', 1, 110, 40);
    await pointer(window, 'pointermove', 1, 120, 30);
    expect(patches).toEqual([expected(asset, 10000, -10000)]);
  });

  it('coalesces motion, skips identical rounded offsets and flushes before pointer release', async () => {
    await render(asset);
    const owner = element(asset);
    await pointer(owner, 'pointerdown');
    await pointer(window, 'pointermove', 1, 105, 55, 0, false);
    await pointer(window, 'pointermove', 1, 100, 50, 0, false);
    expect(patches).toEqual([]);
    await frame();
    expect(patches).toEqual([]);

    await pointer(window, 'pointermove', 1, 105, 55, 0, false);
    await pointer(window, 'pointermove', 1, 110, 60, 0, false);
    await frame();
    await pointer(window, 'pointermove', 1, 110, 60);
    expect(patches).toEqual([expected(asset, 27, 11)]);

    await pointer(window, 'pointermove', 1, 112, 61, 0, false);
    await pointer(window, 'pointerup');
    expect(patches).toEqual([expected(asset, 27, 11), expected(asset, 31, 13)]);
    expect(captures.get(owner)?.has(1)).toBe(false);
    await frame();
    expect(patches).toHaveLength(2);
  });

  it('discards a pending update when pointer capture is lost or the coordinate basis changes', async () => {
    await render(asset);
    const owner = element(asset);
    await pointer(owner, 'pointerdown');
    await pointer(window, 'pointermove', 1, 112, 61, 0, false);
    await pointer(owner, 'lostpointercapture');
    await frame();
    expect(patches).toEqual([]);

    await pointer(owner, 'pointerdown');
    await pointer(window, 'pointermove', 1, 112, 61, 0, false);
    await render(asset, {}, true, 2);
    await frame();
    expect(patches).toEqual([]);
  });

  it('converts screen movement to canvas offsets from a nonzero starting position', async () => {
    await render(asset); const owner = element(asset);
    const down = await pointer(owner, 'pointerdown');
    await pointer(window, 'pointermove', 1, 111, 43);
    expect(patches).toEqual([expected(asset, 29, -23)]);
    expect(down.defaultPrevented).toBe(true);
    expect(captures.get(owner)?.has(1)).toBe(true);
  });

  it('isolates movement and ending to the initiating pointer', async () => {
    await render(asset); await pointer(element(asset), 'pointerdown');
    await pointer(window, 'pointermove', 2, 140, 90);
    await pointer(window, 'pointerup', 2);
    expect(patches).toEqual([]);
    await pointer(window, 'pointermove', 1, 110, 60);
    expect(patches).toEqual([expected(asset, 27, 11)]);
  });

  it.each([1, 2])('ignores mouse button %s', async button => {
    await render(asset); const down = await pointer(element(asset), 'pointerdown', 1, 100, 50, button);
    await pointer(window, 'pointermove', 1, 110, 60);
    expect(patches).toEqual([]); expect(captureLog).toEqual([]); expect(down.defaultPrevented).toBe(false);
  });

  it.each(['pointerup', 'pointercancel', 'lostpointercapture'])('ends and releases capture on %s', async type => {
    await render(asset); const owner = element(asset); await pointer(owner, 'pointerdown');
    await pointer(type === 'lostpointercapture' ? owner : window, type);
    await pointer(window, 'pointermove', 1, 110, 60);
    expect(patches).toEqual([]);
    expect(captureLog).toContainEqual(['release', owner, 1]);
    expect(captures.get(owner)?.has(1)).toBe(false);
  });

  it('keeps the active drag after another pointer loses capture', async () => {
    await render(asset); const owner = element(asset); await pointer(owner, 'pointerdown');
    await pointer(owner, 'lostpointercapture', 2);
    await pointer(window, 'pointermove', 1, 110, 60);
    expect(patches).toEqual([expected(asset, 27, 11)]);
  });

  it('releases the replaced pointer and starts a single fresh session', async () => {
    await render(asset); const owner = element(asset); await pointer(owner, 'pointerdown');
    await pointer(owner, 'pointerdown', 2, 120, 80);
    await pointer(window, 'pointermove', 2, 130, 90);
    expect(patches).toEqual([expected(asset, 27, 11)]);
    expect(captureLog).toEqual([['set', owner, 1], ['release', owner, 1], ['set', owner, 2]]);
  });

  it.each(['disable', 'remove', 'unmount'])('cancels an ongoing drag on %s', async change => {
    await render(asset); const owner = element(asset); await pointer(owner, 'pointerdown');
    if (change === 'unmount') await act(async () => root.render(null));
    else if (change === 'disable') await render(asset, {}, false);
    else await render(asset, asset === 'frame' ? { chatFrameDecorationPreset: 'none' }
      : asset === 'decoration' ? { messageDecorationPreset: 'none' } : { bubbleSkinPreset: 'none' });
    await pointer(window, 'pointermove', 1, 110, 60);
    expect(patches).toEqual([]); expect(captureLog).toContainEqual(['release', owner, 1]);
  });

  it('keeps the original baseline while config offsets rerender during dragging', async () => {
    await render(asset); await pointer(element(asset), 'pointerdown');
    await pointer(window, 'pointermove', 1, 110, 60);
    const nextPatches: Partial<OverlayConfig>[] = [];
    await render(asset, expected(asset, 27, 11), true, 0.5, patch => { nextPatches.push(patch); });
    await pointer(window, 'pointermove', 1, 120, 70);
    expect(patches).toEqual([expected(asset, 27, 11)]);
    expect(nextPatches).toEqual([expected(asset, 47, 31)]);
  });

  it('uses screen pixels directly when preview scale is invalid', async () => {
    await render(asset, {}, true, 0); await pointer(element(asset), 'pointerdown');
    await pointer(window, 'pointermove', 1, 111, 43);
    expect(patches).toEqual([expected(asset, 18, -16)]);
  });

  it('rounds the final canvas offsets at a zoomed preview', async () => {
    await render(asset, {}, true, 2); await pointer(element(asset), 'pointerdown');
    await pointer(window, 'pointermove', 1, 111, 43);
    expect(patches).toEqual([expected(asset, 13, -12)]);
  });

  it('does not drag without a configuration callback', async () => {
    await render(asset, {}, false); const owner = element(asset);
    const down = await pointer(owner, 'pointerdown'); await pointer(window, 'pointermove', 1, 110, 60);
    expect(patches).toEqual([]); expect(captureLog).toEqual([]); expect(down.defaultPrevented).toBe(false);
  });

  it('cancels dragging when switching into the Kiku layout', async () => {
    await render(asset); const owner = element(asset); await pointer(owner, 'pointerdown');
    await render(asset, { layoutTemplate: 'kikuChat' });
    await pointer(window, 'pointermove', 1, 110, 60);
    expect(patches).toEqual([]); expect(captureLog).toContainEqual(['release', owner, 1]);
  });
});

describe('frame decoration preview scaling', () => {
  it('releases a drag when the preview scale changes and uses the new scale for the next gesture', async () => {
    await render('frame');
    const owner = element('frame');
    await pointer(owner, 'pointerdown');
    await pointer(window, 'pointermove', 1, 110, 60);
    expect(patches).toEqual([{ chatFrameDecorationOffsetX: 27, chatFrameDecorationOffsetY: 11 }]);

    await render('frame', { chatFrameDecorationOffsetX: 27, chatFrameDecorationOffsetY: 11 }, true, 1);
    expect(captures.get(owner)?.has(1)).toBe(false);
    expect(captureLog).toContainEqual(['release', owner, 1]);
    await pointer(window, 'pointermove', 1, 120, 70);
    expect(patches).toHaveLength(1);

    await pointer(element('frame'), 'pointerdown', 2, 120, 70);
    await pointer(window, 'pointermove', 2, 130, 80);
    expect(patches).toEqual([
      { chatFrameDecorationOffsetX: 27, chatFrameDecorationOffsetY: 11 },
      { chatFrameDecorationOffsetX: 37, chatFrameDecorationOffsetY: 21 },
    ]);
    await pointer(window, 'pointerup', 2);
    expect(captures.get(owner)?.has(2)).toBe(false);
  });
});

describe('message decoration drag render branches', () => {
  describe.each(['decoration', 'css skin', 'custom skin'] as const)('%s in a scaled cat card', asset => {
    it('uses the actual angle when a long message has no room to tilt', async () => {
      await render(asset, { layoutTemplate: 'catBubble', enableMessageTilt: true, catSide: 'left' }, true, .25);
      container.querySelector<HTMLElement>('.cat-row')!.style.setProperty('--lean', '0');
      await pointer(element(asset), 'pointerdown');
      await pointer(window, 'pointermove', 1, 120, 50);
      expect(patches).toEqual([expected(asset, 87, -9)]);
    });

    it.each(['left', 'right'] as const)('accounts for both scales and the tilt on the %s', async catSide => {
      await render(asset, { layoutTemplate: 'catBubble', enableMessageTilt: true, catSide }, true, .5);
      container.querySelector<HTMLElement>('.cat-row')!.style.scale = '0.5';
      await pointer(element(asset), 'pointerdown');
      await pointer(window, 'pointermove', 1, 120, 50);
      expect(patches).toEqual([catSide === 'left' ? expected(asset, 87, -8) : expected(asset, -73, -10)]);
    });
  });

  describe.each(['decoration', 'css skin', 'custom skin'] as const)('%s in tilted SMS bubbles', asset => {
    it.each([
      { username: 'bob', side: 'left', scale: 0.5, x: 171, y: -102 },
      { username: 'bob', side: 'left', scale: 2, x: 48, y: -32 },
      { username: 'alice', side: 'right', scale: 0.5, x: -149, y: -116 },
      { username: 'alice', side: 'right', scale: 2, x: -32, y: -36 },
    ])('follows pointer movement on the $side at preview scale $scale', async ({ username, scale, x, y }) => {
      await render(asset, { layoutTemplate: 'smsBubble', enableMessageTilt: true }, true, scale, update, username);
      await pointer(element(asset), 'pointerdown');
      await pointer(window, 'pointermove', 1, 180, 0);
      expect(patches).toEqual([expected(asset, x, y)]);
    });

    it.each(['tilt', 'scale', 'alignment', 'layout'] as const)('cancels dragging when the %s coordinate basis changes', async change => {
      const smsConfig = { layoutTemplate: 'smsBubble' as const, enableMessageTilt: true };
      await render(asset, smsConfig); const owner = element(asset);
      await pointer(owner, 'pointerdown');
      await render(asset, { ...smsConfig,
        ...(change === 'tilt' ? { enableMessageTilt: false } : {}),
        ...(change === 'layout' ? { layoutTemplate: 'classicBubble' as const } : {}),
      }, true, change === 'scale' ? 1 : 0.5, update, change === 'alignment' ? 'bob' : 'alice');
      await pointer(window, 'pointermove', 1, 180, 0);
      expect(patches).toEqual([]);
      expect(captureLog).toContainEqual(['release', owner, 1]);
    });
  });

  it.each(['decoration', 'css skin', 'custom skin'] as const)('mirrors %s horizontal offsets for right SMS bubbles', async asset => {
    await render(asset, { layoutTemplate: 'smsBubble' });
    await pointer(element(asset), 'pointerdown'); await pointer(window, 'pointermove', 1, 110, 60);
    expect(patches).toEqual([expected(asset, -13, 11)]);
  });

  it.each(['css skin', 'custom skin'] as const)('captures the %s owner when pointerdown bubbles from a child', async asset => {
    await render(asset); const owner = element(asset); const child = document.createElement('span'); owner.append(child);
    await pointer(child, 'pointerdown'); await pointer(window, 'pointermove', 1, 110, 60);
    expect(captureLog[0]).toEqual(['set', owner, 1]);
    expect(patches).toEqual([expected(asset, 27, 11)]);
  });

  it.each(['decoration', 'css skin', 'custom skin'] as const)('cancels %s dragging when its message hides', async asset => {
    await render(asset, { hideAfter: 1 }); const owner = element(asset); await pointer(owner, 'pointerdown');
    await act(async () => { vi.advanceTimersByTime(1000); });
    await pointer(window, 'pointermove', 1, 110, 60);
    expect(container.querySelector('.chat-message-flow')).toBeNull();
    expect(patches).toEqual([]); expect(captureLog).toContainEqual(['release', owner, 1]);
  });

  it('cancels dragging at the beginning of the message exit animation', async () => {
    await render('decoration', { hideAfter: 1, animationOut: 'fadeOut', reducedMotion: false, animationSpeed: 100 });
    const owner = element('decoration'); await pointer(owner, 'pointerdown');
    await act(async () => { vi.advanceTimersByTime(1000); });
    expect(container.querySelector<HTMLElement>('.chat-message-flow')?.dataset.messageFlowState).toBe('exiting');
    await pointer(window, 'pointermove', 1, 110, 60);
    expect(patches).toEqual([]); expect(captureLog).toContainEqual(['release', owner, 1]);
  });

  it('renders custom image skins as image-backed frames', async () => {
    await render('custom skin');
    expect(element('custom skin').style.backgroundImage).toContain('https://example.com/frame.png');
  });

  it.each(['decoration', 'frame'] as const)('drags a custom %s image and cancels when its URL is cleared', async asset => {
    const patch: Partial<OverlayConfig> = asset === 'decoration'
      ? { messageDecorationPreset: 'custom', messageDecorationCustomUrl: 'https://example.com/ornament.png' }
      : { chatFrameDecorationPreset: 'custom', chatFrameDecorationCustomUrl: 'https://example.com/ornament.png' };
    await render(asset, patch); const owner = element(asset);
    expect(owner.tagName).toBe('IMG'); expect(owner.getAttribute('src')).toBe('https://example.com/ornament.png');
    await pointer(owner, 'pointerdown'); await pointer(window, 'pointermove', 1, 110, 60);
    await render(asset, { ...patch, ...(asset === 'decoration'
      ? { messageDecorationCustomUrl: '' } : { chatFrameDecorationCustomUrl: '' }) });
    await pointer(window, 'pointermove', 1, 120, 70);
    expect(patches).toEqual([expected(asset, 27, 11)]);
    expect(captureLog).toContainEqual(['release', owner, 1]);
  });

  it('replaces a decoration drag with a bubble skin drag without leaking the old session', async () => {
    await render('decoration'); const decoration = element('decoration'); const skin = element('css skin');
    await pointer(decoration, 'pointerdown'); await pointer(skin, 'pointerdown', 2);
    await pointer(window, 'pointermove', 1, 110, 60); await pointer(window, 'pointermove', 2, 110, 60);
    expect(patches).toEqual([{ bubbleSkinOffsetX: 27, bubbleSkinOffsetY: 11 }]);
    expect(captureLog).toEqual([['set', decoration, 1], ['release', decoration, 1], ['set', skin, 2]]);
  });
});
