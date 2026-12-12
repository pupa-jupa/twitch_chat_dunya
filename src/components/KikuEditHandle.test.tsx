// @vitest-environment jsdom
import { act, type ComponentProps } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG, type OverlayConfig } from '../types/chat';
import { KikuEditHandle } from './KikuEditHandle';

type Props = ComponentProps<typeof KikuEditHandle>;
let root: Root;
let container: HTMLDivElement;
let props: Props;
let patches: Partial<OverlayConfig>[];
let selections: string[];
let captured: Set<number>;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => window.setTimeout(() => callback(16), 16));
  vi.stubGlobal('cancelAnimationFrame', (handle: number) => window.clearTimeout(handle));
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  patches = [];
  selections = [];
  captured = new Set();
  props = {
    config: { ...DEFAULT_CONFIG, kikuBodyOffsetX: 12, kikuBodyOffsetY: -8 },
    target: 'body',
    bounds: { x: 10, y: 20, width: 100, height: 50 },
    coordinateRef: { current: null },
    kikuEditor: { enabled: true, selectedTarget: null, onSelectTarget: target => selections.push(target) },
    onUpdateConfig: patch => patches.push(patch),
  };
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

async function render(overrides: Partial<Props> = {}) {
  props = { ...props, ...overrides };
  await act(async () => root.render(props.sourceSize
    ? <KikuEditHandle {...props} />
    : <svg><KikuEditHandle {...props} /></svg>));
  const element = container.querySelector<SVGGElement | HTMLButtonElement>('[data-kiku-edit-target]');
  if (element) {
    element.setPointerCapture = id => { captured.add(id); };
    element.hasPointerCapture = id => captured.has(id);
    element.releasePointerCapture = id => { captured.delete(id); };
  }
  return element;
}

function handle() {
  const element = container.querySelector<SVGGElement | HTMLButtonElement>('[data-kiku-edit-target]');
  if (!element) throw new Error('Missing editing handle');
  return element;
}

async function pointer(type: string, pointerId = 7, clientX = 100, clientY = 200, button = 0, element: EventTarget = type === 'pointerdown' || type === 'lostpointercapture' ? handle() : window, advanceFrame = true) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY, button });
  Object.defineProperty(event, 'pointerId', { value: pointerId });
  await act(async () => { element.dispatchEvent(event); });
  if (advanceFrame && type === 'pointermove') await frame();
  return event;
}

async function frame() {
  await act(async () => vi.advanceTimersByTime(16));
}

async function key(value: string, shiftKey = false) {
  const event = new KeyboardEvent('keydown', { key: value, shiftKey, bubbles: true, cancelable: true });
  await act(async () => { handle().dispatchEvent(event); });
  return event;
}

describe('Kiku editing handle accessibility and keyboard controls', () => {
  it.each([
    { kikuEditor: undefined },
    { kikuEditor: { enabled: false, selectedTarget: null, onSelectTarget: () => {} } },
    { onUpdateConfig: undefined },
  ] satisfies Partial<Props>[])('hides the control when editing cannot update the config (%j)', async overrides => {
    await render(overrides);
    expect(container.querySelector('[data-kiku-edit-target]')).toBeNull();
  });

  it('exposes selection and a keyboard focus target for the SVG control', async () => {
    await render();
    expect(handle().getAttribute('role')).toBe('button');
    expect(handle().getAttribute('tabindex')).toBe('0');
    expect(handle().getAttribute('aria-label')).toBe('Плашка сообщения');
    expect(handle().getAttribute('aria-pressed')).toBe('false');
    await render({ kikuEditor: { ...props.kikuEditor!, selectedTarget: 'body' } });
    expect(handle().getAttribute('aria-pressed')).toBe('true');
    expect(handle().classList.contains('is-selected')).toBe(true);
  });

  it.each(['Enter', ' '])('selects with %j without moving the composition', async value => {
    await render();
    expect((await key(value)).defaultPrevented).toBe(true);
    expect(selections).toEqual(['body']);
    expect(patches).toEqual([]);
  });

  it.each(['svg', 'html'])('keeps the %s handle ready for arrow keys after pointer selection', async kind => {
    await render(kind === 'html' ? { sourceSize: { width: 500, height: 790 }, target: 'chat' } : {});
    await pointer('pointerdown');
    await pointer('pointerup');
    expect(document.activeElement).toBe(handle());
    await act(async () => document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })));
    expect(patches).toEqual([kind === 'html'
      ? { kikuChatOffsetX: 1, kikuChatOffsetY: 0 }
      : { kikuBodyOffsetX: 13, kikuBodyOffsetY: -8 }]);
  });

  it('selects on an assistive click without a pointer or keyboard event', async () => {
    await render();
    await act(async () => handle().dispatchEvent(new MouseEvent('click', { bubbles: true })));
    expect(selections).toEqual(['body']);
    expect(patches).toEqual([]);
  });

  it.each([
    ['ArrowLeft', false, { kikuBodyOffsetX: 11, kikuBodyOffsetY: -8 }],
    ['ArrowRight', false, { kikuBodyOffsetX: 13, kikuBodyOffsetY: -8 }],
    ['ArrowUp', false, { kikuBodyOffsetX: 12, kikuBodyOffsetY: -9 }],
    ['ArrowDown', false, { kikuBodyOffsetX: 12, kikuBodyOffsetY: -7 }],
    ['ArrowLeft', true, { kikuBodyOffsetX: 2, kikuBodyOffsetY: -8 }],
    ['ArrowDown', true, { kikuBodyOffsetX: 12, kikuBodyOffsetY: 2 }],
  ] as const)('moves by source units for %s (shift=%s)', async (value, shift, expected) => {
    await render();
    expect((await key(value, shift)).defaultPrevented).toBe(true);
    expect(selections).toEqual(['body']);
    expect(patches).toEqual([expected]);
  });

  it('bounds movement and uses the current config after a rerender', async () => {
    await render({ config: { ...props.config, kikuBodyOffsetX: 199, kikuBodyOffsetY: -199 } });
    await key('ArrowRight', true);
    await render({ config: { ...props.config, kikuBodyOffsetX: 200 } });
    await key('ArrowUp', true);
    expect(patches).toEqual([
      { kikuBodyOffsetX: 200, kikuBodyOffsetY: -199 },
      { kikuBodyOffsetX: 200, kikuBodyOffsetY: -200 },
    ]);
  });

  it('leaves unrelated keys available to the surrounding UI', async () => {
    await render();
    expect((await key('Escape')).defaultPrevented).toBe(false);
    expect(selections).toEqual([]);
    expect(patches).toEqual([]);
  });
});

describe('Kiku editing handle pointer coordinates', () => {
  it.each([
    [{ a: .25, b: 0, c: 0, d: .5 }, 110, 190, { kikuBodyOffsetX: 52, kikuBodyOffsetY: -28 }],
    [{ a: 0, b: 2, c: -2, d: 0 }, 110, 220, { kikuBodyOffsetX: 22, kikuBodyOffsetY: -13 }],
  ] as const)('uses the full SVG screen transform (%j)', async (matrix, x, y, expected) => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.getScreenCTM = () => matrix as DOMMatrix;
    await render({ coordinateRef: { current: svg }, previewScale: 99 });
    expect((await pointer('pointerdown')).defaultPrevented).toBe(true);
    await pointer('pointermove', 7, x, y);
    expect(selections).toEqual(['body']);
    expect(patches).toEqual([expected]);
  });

  it.each(['missing coordinate', 'SVG with null matrix'])('falls back to preview scale for %s', async scenario => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.getScreenCTM = () => null;
    await render({ previewScale: .5, coordinateRef: { current: scenario === 'missing coordinate' ? null : svg } });
    await pointer('pointerdown');
    await pointer('pointermove', 7, 110, 195);
    expect(patches).toEqual([{ kikuBodyOffsetX: 32, kikuBodyOffsetY: -18 }]);
  });

  it('maps the HTML preview bounds into independent source dimensions', async () => {
    const coordinate = document.createElement('div');
    coordinate.getBoundingClientRect = () => new DOMRect(300, 400, 960, 270);
    await render({ sourceSize: { width: 1920, height: 1080 }, coordinateRef: { current: coordinate }, previewScale: 99, target: 'chat' });
    expect(handle().tagName).toBe('BUTTON');
    expect(handle().getAttribute('type')).toBe('button');
    await pointer('pointerdown');
    await pointer('pointermove', 7, 120, 190);
    expect(patches).toEqual([{ kikuChatOffsetX: 40, kikuChatOffsetY: -40 }]);
  });

  it('clamps large drag deltas to the target bounds', async () => {
    await render();
    await pointer('pointerdown');
    await pointer('pointermove', 7, 1000, -1000);
    expect(patches).toEqual([{ kikuBodyOffsetX: 200, kikuBodyOffsetY: -200 }]);
  });
});

describe('Kiku editing handle pointer lifecycle', () => {
  it('does not start a drag when selection removes the live card before pointer capture', async () => {
    const onDragChange = vi.fn();
    await render({ kikuEditor: { ...props.kikuEditor!, onSelectTarget: () => root.render(null), onDragChange } });
    await pointer('pointerdown');
    await pointer('pointermove', 7, 110, 210);
    await pointer('pointerup');
    expect(patches).toEqual([]);
    expect(onDragChange).not.toHaveBeenCalled();
  });

  it('coalesces Kiku moves to the latest clamped coordinates and flushes on release', async () => {
    await render();
    await pointer('pointerdown');
    await pointer('pointermove', 7, 1000, -1000, 0, window, false);
    await pointer('pointermove', 7, 1100, -1100, 0, window, false);
    expect(patches).toEqual([]);
    await frame();
    await pointer('pointermove', 7, 1200, -1200);
    expect(patches).toEqual([{ kikuBodyOffsetX: 200, kikuBodyOffsetY: -200 }]);
    await pointer('pointermove', 7, 111, 205, 0, window, false);
    await pointer('pointerup');
    expect(patches).toEqual([{ kikuBodyOffsetX: 200, kikuBodyOffsetY: -200 }, { kikuBodyOffsetX: 23, kikuBodyOffsetY: -3 }]);
    await frame();
    expect(patches).toHaveLength(2);
  });

  it('cancels Kiku motion queued for a stale preview scale', async () => {
    await render();
    await pointer('pointerdown');
    await pointer('pointermove', 7, 110, 205, 0, window, false);
    await render({ previewScale: 2 });
    await frame();
    expect(patches).toEqual([]);
    expect(captured.has(7)).toBe(false);
  });

  it.each(['reset', 'selection'])('discards queued and later pointer moves after a new %s', async action => {
    await render({ kikuEditor: { ...props.kikuEditor!, selectedTarget: 'body' } });
    await pointer('pointerdown');
    await pointer('pointermove', 7, 110, 205, 0, window, false);
    if (action === 'reset') await render({ config: DEFAULT_CONFIG });
    else await render({ kikuEditor: { ...props.kikuEditor!, selectedTarget: 'paw' } });
    await frame();
    await pointer('pointermove', 7, 120, 215);
    expect(patches).toEqual([]);
    expect(captured.size).toBe(0);
  });

  it('keeps arrow movements when the pointer is released after a keyboard correction', async () => {
    await render();
    await pointer('pointerdown');
    await pointer('pointermove', 7, 110, 205, 0, window, false);
    await key('ArrowLeft');
    await pointer('pointerup');
    expect(patches).toEqual([{ kikuBodyOffsetX: 11, kikuBodyOffsetY: -8 }]);
    expect(captured.size).toBe(0);
  });

  it('announces drag visibility only for the captured pointer and restores it on release', async () => {
    const dragging: boolean[] = [];
    await render({ kikuEditor: { ...props.kikuEditor!, onDragChange: value => dragging.push(value) } });
    await pointer('pointerdown');
    expect(handle().classList.contains('is-dragging')).toBe(true);
    expect(dragging).toEqual([true]);
    await pointer('pointerup', 8);
    expect(dragging).toEqual([true]);
    await pointer('pointerup', 7);
    expect(handle().classList.contains('is-dragging')).toBe(false);
    expect(dragging).toEqual([true, false]);
  });

  it('hides other handles only while another handle is dragging', async () => {
    await render({ kikuEditor: { ...props.kikuEditor!, dragging: true } });
    expect(handle().classList.contains('is-drag-hidden')).toBe(true);
    await render({ kikuEditor: { ...props.kikuEditor!, dragging: false } });
    expect(handle().classList.contains('is-drag-hidden')).toBe(false);
  });
  it.each([1, 2])('ignores mouse button %i', async button => {
    await render();
    expect((await pointer('pointerdown', 7, 100, 200, button)).defaultPrevented).toBe(false);
    await pointer('pointermove', 7, 110, 210);
    expect(selections).toEqual([]);
    expect(patches).toEqual([]);
    expect(captured.size).toBe(0);
  });

  it.each(['pointerup', 'pointercancel'])('only the active pointer can move or end the drag via %s', async ending => {
    await render();
    await pointer('pointerdown');
    await pointer('pointermove', 8, 120, 220);
    await pointer(ending, 8);
    await pointer('pointermove', 7, 104, 206);
    await pointer(ending, 7);
    await pointer('pointermove', 7, 180, 280);
    expect(patches).toEqual([{ kikuBodyOffsetX: 16, kikuBodyOffsetY: -2 }]);
    expect(captured.size).toBe(0);
  });

  it('ignores another pointer losing capture while the active pointer still drags', async () => {
    await render();
    await pointer('pointerdown');
    await pointer('lostpointercapture', 8);
    await pointer('pointermove', 7, 104, 206);
    expect(patches).toEqual([{ kikuBodyOffsetX: 16, kikuBodyOffsetY: -2 }]);
  });

  it('stops updating when the active pointer loses capture', async () => {
    await render();
    await pointer('pointerdown');
    captured.delete(7);
    await pointer('lostpointercapture');
    await pointer('pointermove', 7, 104, 206);
    expect(patches).toEqual([]);
  });

  it('replaces an active drag with a new pointer and a fresh origin', async () => {
    await render();
    await pointer('pointerdown');
    await pointer('pointerdown', 8, 150, 250);
    await pointer('pointermove', 7, 110, 210);
    await pointer('pointermove', 8, 153, 254);
    expect(patches).toEqual([{ kikuBodyOffsetX: 15, kikuBodyOffsetY: -4 }]);
    expect([...captured]).toEqual([8]);
  });

  it('keeps one start baseline across config updates during the drag', async () => {
    await render();
    await pointer('pointerdown');
    await pointer('pointermove', 7, 110, 210);
    await render({ config: { ...props.config, kikuBodyOffsetX: 22, kikuBodyOffsetY: 2 } });
    await pointer('pointermove', 7, 120, 220);
    expect(patches).toEqual([
      { kikuBodyOffsetX: 22, kikuBodyOffsetY: 2 },
      { kikuBodyOffsetX: 32, kikuBodyOffsetY: 12 },
    ]);
  });

  it('ends the old drag if the mounted control changes target', async () => {
    await render();
    await pointer('pointerdown');
    await render({ target: 'paw' });
    await pointer('pointermove', 7, 110, 210);
    expect(patches).toEqual([]);
    expect(captured.size).toBe(0);
    await pointer('pointerdown', 8);
    await pointer('pointermove', 8, 105, 202);
    expect(patches).toEqual([{ kikuPawOffsetX: 5, kikuPawOffsetY: 2 }]);
  });

  it.each(['disabled', 'no updater', 'unmounted'])('removes an active drag when %s', async change => {
    await render();
    await pointer('pointerdown');
    if (change === 'disabled') await render({ kikuEditor: { ...props.kikuEditor!, enabled: false } });
    else if (change === 'no updater') await render({ onUpdateConfig: undefined });
    else await act(async () => root.render(null));
    await pointer('pointermove', 7, 110, 210);
    expect(patches).toEqual([]);
    expect(captured.size).toBe(0);
  });
});
