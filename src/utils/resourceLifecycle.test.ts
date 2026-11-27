import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getPreviewDragDelta, startPointerDragSession, startSocketKeepAlive } from './resourceLifecycle';

class ManualPointerTarget {
  private listeners = new Map<string, Set<(event: PointerEvent) => void>>();

  addEventListener(type: string, listener: (event: PointerEvent) => void) {
    const listeners = this.listeners.get(type) ?? new Set();
    listeners.add(listener);
    this.listeners.set(type, listeners);
  }

  removeEventListener(type: string, listener: (event: PointerEvent) => void) {
    this.listeners.get(type)?.delete(listener);
  }

  dispatch(type: string, pointerId = 1) {
    [...(this.listeners.get(type) ?? [])].forEach(listener => listener({ type, pointerId } as PointerEvent));
  }

  count(type: string) {
    return this.listeners.get(type)?.size ?? 0;
  }
}

describe('resource lifecycle helpers', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => setTimeout(() => callback(16), 16));
    vi.stubGlobal('cancelAnimationFrame', clearTimeout);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it.each([
    { rotation: 90, mirrored: false, scale: 1, x: -50, y: -80 },
    { rotation: 90, mirrored: true, scale: 1, x: 50, y: -80 },
    { rotation: -90, mirrored: true, scale: 0.5, x: -100, y: 160 },
  ])('maps screen motion into local axes before mirroring ($rotation degrees, scale $scale, mirrored $mirrored)', ({ rotation, mirrored, scale, x, y }) => {
    const delta = getPreviewDragDelta(80, -50, scale, mirrored, rotation);
    expect(delta.x).toBeCloseTo(x, 10);
    expect(delta.y).toBeCloseTo(y, 10);
  });

  it('isolates an owned pointer and releases its capture once on repeated cleanup', () => {
    const target = new ManualPointerTarget();
    const captures = new Set<number>();
    const released: number[] = [];
    const captureTarget = {
      setPointerCapture: (id: number) => { captures.add(id); },
      hasPointerCapture: (id: number) => captures.has(id),
      releasePointerCapture: (id: number) => { released.push(id); captures.delete(id); },
    };
    let moves = 0;
    const stop = startPointerDragSession(target, () => { moves += 1; }, { pointerId: 7, captureTarget });
    target.dispatch('pointermove', 2);
    target.dispatch('pointercancel', 2);
    target.dispatch('pointerup', 2);
    target.dispatch('pointermove', 7);
    expect(moves).toBe(0);
    expect(captures.has(7)).toBe(true);
    stop({ pointerId: 2 });
    expect(captures.has(7)).toBe(true);
    target.dispatch('pointerup', 7);
    stop();
    vi.advanceTimersByTime(16);
    expect(moves).toBe(1);
    expect(released).toEqual([7]);
    expect(target.count('pointermove')).toBe(0);
  });

  it.each(['already released', 'detached owner'] as const)('cleans listeners after capture is %s', state => {
    const target = new ManualPointerTarget();
    let moves = 0;
    const captureTarget = {
      setPointerCapture: () => undefined,
      hasPointerCapture: () => {
        if (state === 'detached owner') throw new DOMException('Detached');
        return false;
      },
      releasePointerCapture: () => { throw new Error('Capture was already released'); },
    };
    const stop = startPointerDragSession(target, () => { moves += 1; }, { pointerId: 7, captureTarget });
    expect(() => stop()).not.toThrow();
    target.dispatch('pointermove', 7);
    expect(moves).toBe(0);
    expect(target.count('pointermove')).toBe(0);
    expect(target.count('pointerup')).toBe(0);
    expect(target.count('pointercancel')).toBe(0);
  });

  it('removes pointer listeners on pointer up and ignores later movement', () => {
    const target = new ManualPointerTarget();
    let moves = 0;
    const stop = startPointerDragSession(target, () => { moves += 1; });

    target.dispatch('pointermove');
    target.dispatch('pointerup');
    target.dispatch('pointermove');
    stop();

    expect(moves).toBe(1);
    expect(target.count('pointermove')).toBe(0);
    expect(target.count('pointerup')).toBe(0);
    expect(target.count('pointercancel')).toBe(0);
  });

  it('removes pointer listeners on cancel or owning-component cleanup', () => {
    const cancelledTarget = new ManualPointerTarget();
    startPointerDragSession(cancelledTarget, () => undefined);
    cancelledTarget.dispatch('pointercancel');

    expect(cancelledTarget.count('pointermove')).toBe(0);

    const unmountedTarget = new ManualPointerTarget();
    const stop = startPointerDragSession(unmountedTarget, () => undefined);
    stop();

    expect(unmountedTarget.count('pointermove')).toBe(0);
    expect(unmountedTarget.count('pointerup')).toBe(0);
    expect(unmountedTarget.count('pointercancel')).toBe(0);
  });

  it('keeps each socket ping interval isolated from older socket cleanup', () => {
    const callbacks = new Map<number, () => void>();
    const cleared: number[] = [];
    let nextHandle = 1;
    const schedule = (callback: () => void) => {
      const handle = nextHandle++;
      callbacks.set(handle, callback);
      return handle;
    };
    const clear = (handle: number) => {
      cleared.push(handle);
      callbacks.delete(handle);
    };
    const firstSent: string[] = [];
    const secondSent: string[] = [];
    const firstStop = startSocketKeepAlive(
      { readyState: 1, send: value => firstSent.push(value) },
      schedule,
      clear,
    );
    const secondStop = startSocketKeepAlive(
      { readyState: 1, send: value => secondSent.push(value) },
      schedule,
      clear,
    );

    firstStop();
    callbacks.get(2)?.();

    expect(cleared).toEqual([1]);
    expect(firstSent).toEqual([]);
    expect(secondSent).toEqual(['PING :tmi.twitch.tv']);

    secondStop();
    expect(cleared).toEqual([1, 2]);
  });
});
