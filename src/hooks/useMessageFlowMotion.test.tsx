// @vitest-environment jsdom
import { act, useRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useMessageFlowMotion } from './useMessageFlowMotion';

interface Item { id: string; x?: number; y: number; height?: number; exiting?: boolean }
interface Motion {
  element: HTMLElement;
  frames: Keyframe[];
  options: KeyframeAnimationOptions;
  cancel: ReturnType<typeof vi.fn>;
  onfinish: (() => void) | null;
}

let container: HTMLDivElement;
let root: Root;
let motions: Motion[];
let resizeCallbacks: ResizeObserverCallback[];
let measuredTops: Map<string, number>;
let observerTargets: HTMLElement[][];

function Flow({ items, revision = 0, reducedMotion = false, duration = 320, exitDuration, entryDirection, containerKey = 0 }: {
  items: Item[]; revision?: number; reducedMotion?: boolean; duration?: number; exitDuration?: number;
  entryDirection?: 'top-to-bottom' | 'bottom-to-top'; containerKey?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useMessageFlowMotion(ref, {
    layoutKey: items.map(item => item.id).join(','),
    layoutRevision: revision,
    entryDurationMs: duration,
    layoutDurationMs: 180,
    exitDurationMs: exitDuration,
    reducedMotion,
    entryDirection,
  });
  return <div key={containerKey} ref={ref}>{items.map(item => (
    <div key={item.id} data-chat-message-id={item.id}
      data-message-flow-state={item.exiting ? 'exiting' : 'entered'}
      ref={element => {
        if (element) Object.defineProperties(element, {
          offsetLeft: { configurable: true, value: item.x ?? 0 },
          offsetTop: { configurable: true, get: () => measuredTops.get(item.id) ?? item.y },
          offsetHeight: { configurable: true, value: item.height ?? 0 },
        });
      }} />
  ))}</div>;
}

function render(items: Item[], options: Omit<Parameters<typeof Flow>[0], 'items'> = {}) {
  act(() => root.render(<Flow items={items} {...options} />));
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  motions = [];
  resizeCallbacks = [];
  measuredTops = new Map();
  observerTargets = [];
  vi.stubGlobal('ResizeObserver', class {
    targets: HTMLElement[] = [];
    constructor(callback: ResizeObserverCallback) { resizeCallbacks.push(callback); observerTargets.push(this.targets); }
    observe(element: HTMLElement) { this.targets.push(element); }
    unobserve(element: HTMLElement) { this.targets.splice(this.targets.indexOf(element), 1); }
    disconnect() { this.targets.length = 0; }
  });
  Object.defineProperty(HTMLElement.prototype, 'animate', {
    configurable: true,
    value: function (this: HTMLElement, frames: Keyframe[], options: KeyframeAnimationOptions) {
      const motion: Motion = { element: this, frames, options, cancel: vi.fn(), onfinish: null };
      motions.push(motion);
      return motion as unknown as Animation;
    },
  });
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  delete (HTMLElement.prototype as Partial<HTMLElement>).animate;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('message flow animation lifecycle', () => {
  it('creates no observer for reduced motion or when neither entry nor exit can move the list', () => {
    const items = [{ id: 'old', y: 100 }];
    render(items, { reducedMotion: true });
    render(items, { duration: 0, exitDuration: 0 });
    expect(observerTargets).toHaveLength(0);
    render(items, { duration: 0, exitDuration: 180 });
    expect(observerTargets).toHaveLength(1);
    expect(observerTargets[0]).toHaveLength(1);
    expect(motions).toHaveLength(0);
  });

  it('keeps retained cards observed and releases an exiting card with the same layout key', () => {
    render([{ id: 'old', y: 100 }]);
    const old = container.querySelector('[data-chat-message-id]');
    render([{ id: 'new', y: 0 }, { id: 'old', y: 140 }]);
    expect(observerTargets).toHaveLength(1);
    expect(observerTargets[0]).toContain(old);
    render([{ id: 'new', y: 0 }, { id: 'old', y: 140, exiting: true }], { revision: 1 });
    expect(observerTargets[0]).not.toContain(old);
  });

  it('skips hidden measurements and seeds the visible layout without animating stale coordinates', () => {
    const readTop = vi.fn(() => 180);
    render([{ id: 'old', y: 100 }]);
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    const element = container.querySelector('[data-chat-message-id]')!;
    Object.defineProperty(element, 'offsetTop', { configurable: true, get: readTop });
    act(() => resizeCallbacks.at(-1)?.([], {} as ResizeObserver));
    expect(readTop).not.toHaveBeenCalled();
    render([{ id: 'old', y: 180 }], { revision: 1 });
    expect(motions).toHaveLength(0);
    visibility.mockReturnValue('visible');
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    expect(observerTargets).toHaveLength(1);
    expect(motions).toHaveLength(0);
    render([{ id: 'old', y: 220 }], { revision: 2 });
    expect(motions[0].frames[0]).toEqual({ transform: 'translate3d(0px, -40px, 0)' });
  });

  it('updates observer membership for hidden expiry without rereading coordinates', () => {
    render([{ id: 'old', y: 100 }]);
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    expect(observerTargets[0]).toHaveLength(1);
    render([{ id: 'old', y: 100, exiting: true }], { revision: 1 });
    expect(observerTargets[0]).toHaveLength(0);
    visibility.mockReturnValue('visible');
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    expect(observerTargets).toHaveLength(1);
    expect(motions).toHaveLength(0);
  });

  it('drains only previously observed cards while hidden, then observes the current cards on wake', () => {
    const row = (id: string) => ({ id, y: 0 });
    render(['gone','exiting','kept'].map(row));
    const list = container.firstElementChild!;
    const hiddenChildren = vi.spyOn(list, 'children', 'get');
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    const items = [row('new'), { ...row('exiting'), exiting: true }, row('kept')];
    render(items);
    expect(observerTargets[0].map(e => e.dataset.chatMessageId)).toEqual(['kept']);
    render([row('different')]);
    render([row('unobserved')]);
    act(() => resizeCallbacks[0]([], {} as ResizeObserver));
    expect(observerTargets[0]).toEqual([]);
    expect(hiddenChildren).not.toHaveBeenCalled();
    visibility.mockReturnValue('visible');
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    expect(observerTargets[0].map(e => e.dataset.chatMessageId)).toEqual(['unobserved']);
    expect(motions).toHaveLength(0);
  });

  it('rebinds size observation after the scene replaces the container without changing message IDs', () => {
    render([{ id: 'old', y: 100 }]);
    const previous = container.querySelector('[data-chat-message-id]')!;
    render([{ id: 'old', y: 100 }], { containerKey: 1 });
    const current = container.querySelector('[data-chat-message-id]')!;
    expect(current).not.toBe(previous);
    expect(observerTargets.at(-1)).toContain(current);
  });

  it.each([
    { direction: 'top-to-bottom' as const, old: 0, next: 120, entry: 0, delta: -120 },
    { direction: 'bottom-to-top' as const, old: 480, next: 360, entry: 480, delta: 120 },
  ])('moves the new and adjacent cards together for $direction entries', ({ direction, old, next, entry, delta }) => {
    render([{ id: 'old', y: old }], { entryDirection: direction });
    render([{ id: 'new', y: entry, height: 120 }, { id: 'old', y: next }], { entryDirection: direction });
    expect(motions).toHaveLength(2);
    expect(motions.map(motion => motion.frames[0])).toEqual([
      { transform: `translate3d(0px, ${delta}px, 0)` }, { transform: `translate3d(0px, ${delta}px, 0)` },
    ]);
    expect(motions[0].options).toEqual(motions[1].options);
  });

  it('does not open a gap when an anchored reverse-flow neighbor stays in place', () => {
    render([{ id: 'old', y: 0 }], { entryDirection: 'bottom-to-top' });
    render([{ id: 'new', y: 120, height: 120 }, { id: 'old', y: 0 }], { entryDirection: 'bottom-to-top' });
    expect(motions).toHaveLength(0);
  });

  it('coordinates a burst of new cards using the full displacement of the retained neighbor', () => {
    render([{ id: 'old', y: 0 }], { entryDirection: 'top-to-bottom' });
    render([{ id: 'new2', y: 0, height: 120 }, { id: 'new1', y: 120, height: 120 }, { id: 'old', y: 240 }], { entryDirection: 'top-to-bottom' });
    expect(motions.map(motion => motion.frames[0].transform)).toEqual(Array(3).fill('translate3d(0px, -240px, 0)'));
  });

  it('includes in-progress neighbor motion in the next card entry', () => {
    render([{ id: 'old', y: 0 }], { entryDirection: 'top-to-bottom' });
    render([{ id: 'new1', y: 0, height: 120 }, { id: 'old', y: 120 }], { entryDirection: 'top-to-bottom' });
    for (const motion of motions) motion.element.style.transform = 'matrix(1, 0, 0, 1, 0, -50)';
    const count = motions.length;
    render([{ id: 'new2', y: 0, height: 120 }, { id: 'new1', y: 120, height: 120 }, { id: 'old', y: 240 }], { entryDirection: 'top-to-bottom' });
    expect(motions.slice(count).map(motion => motion.frames[0].transform)).toEqual(Array(3).fill('translate3d(0px, -170px, 0)'));
  });
  it('retargets a flowing card when a child measurement changes layout without new messages', () => {
    render([{ id: 'old', y: 100 }]);
    render([{ id: 'new', y: 0 }, { id: 'old', y: 240 }]);
    const element = motions[0].element;
    element.style.transform = 'matrix(1, 0, 0, 1, 0, -40)';
    measuredTops.set('old', 180);
    act(() => resizeCallbacks.at(-1)?.([], {} as ResizeObserver));
    expect(motions).toHaveLength(2);
    expect(motions[0].cancel).toHaveBeenCalledOnce();
    expect(motions[1].frames[0]).toEqual({ transform: 'translate3d(0px, 20px, 0)' });
  });

  it('observes size changes even when entry animation is disabled', () => {
    render([{ id: 'old', y: 100 }], { duration: 0 });
    render([{ id: 'new', y: 0 }, { id: 'old', y: 240 }], { duration: 0 });
    measuredTops.set('old', 180);
    act(() => resizeCallbacks.at(-1)?.([], {} as ResizeObserver));
    expect(motions).toHaveLength(0);
    measuredTops.delete('old');
    render([{ id: 'new', y: 0 }, { id: 'old', y: 160 }], { duration: 320, revision: 1 });
    expect(motions[0].frames[0]).toEqual({ transform: 'translate3d(0px, 20px, 0)' });
  });
  it('animates only displaced existing cards from their previous layout', () => {
    render([{ id: 'old', x: 30, y: 100 }]);
    expect(motions).toHaveLength(0);
    render([{ id: 'new', y: 0 }, { id: 'old', x: 10, y: 140 }]);
    expect(motions).toHaveLength(1);
    expect(motions[0].element.dataset.chatMessageId).toBe('old');
    expect(motions[0].frames).toEqual([
      { transform: 'translate3d(20px, -40px, 0)' },
      { transform: 'translate3d(0, 0, 0)' },
    ]);
    expect(motions[0].options.duration).toBe(320);
  });

  it('retargets from the current visible position and ignores a stale finish callback', () => {
    render([{ id: 'old', y: 100 }]);
    render([{ id: 'old', y: 60 }], { revision: 1 });
    const first = motions[0];
    expect(first.options.duration).toBe(180);
    first.element.style.transform = 'matrix(1, 0, 0, 1, 5, 7)';
    render([{ id: 'old', y: 40 }], { revision: 2 });
    const second = motions[1];
    expect(first.cancel).toHaveBeenCalledOnce();
    expect(second.frames[0]).toEqual({ transform: 'translate3d(5px, 27px, 0)' });
    first.onfinish?.();
    render([{ id: 'old', y: 20 }], { revision: 3 });
    expect(second.cancel).toHaveBeenCalledOnce();
    expect(motions[2].frames[0]).toEqual({ transform: 'translate3d(5px, 27px, 0)' });
  });

  it('forgets completed animations before the next layout change', () => {
    render([{ id: 'old', y: 100 }]);
    render([{ id: 'old', y: 60 }], { revision: 1 });
    motions[0].onfinish?.();
    render([{ id: 'old', y: 40 }], { revision: 2 });
    expect(motions[0].cancel).not.toHaveBeenCalled();
    expect(motions[1].frames[0]).toEqual({ transform: 'translate3d(0px, 20px, 0)' });
  });

  it.each([{ reducedMotion: true }, { duration: 0 }])('skips motion for %j', options => {
    render([{ id: 'old', y: 100 }], options);
    render([{ id: 'new', y: 0 }, { id: 'old', y: 140 }], options);
    expect(motions).toHaveLength(0);
  });

  it('stops an in-progress animation immediately when reduced motion is enabled', () => {
    render([{ id: 'old', y: 100 }]);
    render([{ id: 'old', y: 60 }], { revision: 1 });
    render([{ id: 'old', y: 60 }], { revision: 1, reducedMotion: true });
    expect(motions[0].cancel).toHaveBeenCalledOnce();
    expect(motions).toHaveLength(1);
  });

  it('cancels motion when the page becomes hidden and leaves completed work alone on unmount', () => {
    render([{ id: 'old', y: 100 }]);
    render([{ id: 'old', y: 60 }], { revision: 1 });
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    expect(motions[0].cancel).toHaveBeenCalledOnce();
    act(() => root.unmount());
    expect(motions[0].cancel).toHaveBeenCalledOnce();
  });

  it('cancels animations on removed cards and on unmount', () => {
    render([{ id: 'one', y: 100 }, { id: 'two', y: 200 }]);
    render([{ id: 'one', y: 60 }, { id: 'two', y: 160 }], { revision: 1 });
    const [one, two] = motions;
    render([{ id: 'two', y: 140 }], { revision: 1 });
    expect(one.cancel).toHaveBeenCalledOnce();
    expect(two.cancel).toHaveBeenCalledOnce();
    act(() => root.unmount());
    expect(one.cancel).toHaveBeenCalledOnce();
    expect(two.cancel).toHaveBeenCalledOnce();
    expect(motions[2].cancel).toHaveBeenCalledOnce();
  });

  it('lets an exiting card retain its motion until the owner unmounts', () => {
    render([{ id: 'old', y: 100 }]);
    render([{ id: 'old', y: 60 }], { revision: 1 });
    render([{ id: 'old', y: 60, exiting: true }], { revision: 2 });
    expect(motions[0].cancel).not.toHaveBeenCalled();
    act(() => root.unmount());
    expect(motions[0].cancel).toHaveBeenCalledOnce();
  });

  it('renders updates without Web Animations support', () => {
    delete (HTMLElement.prototype as Partial<HTMLElement>).animate;
    render([{ id: 'old', y: 100 }]);
    render([{ id: 'new', y: 0 }, { id: 'old', y: 140 }]);
    expect([...container.querySelectorAll('[data-chat-message-id]')].map(element => (element as HTMLElement).dataset.chatMessageId))
      .toEqual(['new', 'old']);
    expect(motions).toHaveLength(0);
  });
});
