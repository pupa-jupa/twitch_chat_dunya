import { describe, expect, it } from 'vitest';
import { startPointerDragSession, startSocketKeepAlive } from './resourceLifecycle';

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

  dispatch(type: string) {
    [...(this.listeners.get(type) ?? [])].forEach(listener => listener({ type } as PointerEvent));
  }

  count(type: string) {
    return this.listeners.get(type)?.size ?? 0;
  }
}

describe('resource lifecycle helpers', () => {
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
