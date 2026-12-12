import { describe, expect, it } from 'vitest';
import { createFrameCoalescer } from './frameCoalescer';

function createManualFrameScheduler() {
  let nextHandle = 1;
  const callbacks = new Map<number, FrameRequestCallback>();
  const cancelled: number[] = [];

  return {
    request(callback: FrameRequestCallback) {
      const handle = nextHandle++;
      callbacks.set(handle, callback);
      return handle;
    },
    cancel(handle: number) {
      cancelled.push(handle);
      callbacks.delete(handle);
    },
    run(handle: number) {
      const callback = callbacks.get(handle);
      callbacks.delete(handle);
      callback?.(16.67);
    },
    handles() {
      return [...callbacks.keys()];
    },
    cancelled,
  };
}

describe('frame coalescer', () => {
  it('ignores a cancelled callback delivered after the next batch starts', () => {
    const callbacks: FrameRequestCallback[] = [];
    const emitted: number[] = [];
    const updates = createFrameCoalescer<number>(value => emitted.push(value), cb => callbacks.push(cb), () => {});
    updates.schedule(1);
    updates.flush();
    updates.schedule(2);
    callbacks[0](10);
    expect(emitted).toEqual([1]);
    callbacks[1](20);
    expect(emitted).toEqual([1, 2]);
  });

  it('emits only the newest scheduled value once per animation frame', () => {
    const scheduler = createManualFrameScheduler();
    const emitted: number[] = [];
    const coalescer = createFrameCoalescer<number>(
      value => emitted.push(value),
      callback => scheduler.request(callback),
      handle => scheduler.cancel(handle),
    );

    coalescer.schedule(10);
    coalescer.schedule(20);
    coalescer.schedule(30);

    expect(scheduler.handles()).toEqual([1]);
    expect(emitted).toEqual([]);

    scheduler.run(1);

    expect(emitted).toEqual([30]);
  });

  it('flushes the final pending value immediately and cancels its frame', () => {
    const scheduler = createManualFrameScheduler();
    const emitted: string[] = [];
    const coalescer = createFrameCoalescer<string>(
      value => emitted.push(value),
      callback => scheduler.request(callback),
      handle => scheduler.cancel(handle),
    );

    coalescer.schedule('#123456');
    coalescer.flush();

    expect(emitted).toEqual(['#123456']);
    expect(scheduler.cancelled).toEqual([1]);
    expect(scheduler.handles()).toEqual([]);
  });

  it('drops pending work when disposed', () => {
    const scheduler = createManualFrameScheduler();
    const emitted: number[] = [];
    const coalescer = createFrameCoalescer<number>(
      value => emitted.push(value),
      callback => scheduler.request(callback),
      handle => scheduler.cancel(handle),
    );

    coalescer.schedule(42);
    coalescer.dispose();

    expect(emitted).toEqual([]);
    expect(scheduler.cancelled).toEqual([1]);
    expect(scheduler.handles()).toEqual([]);
  });
});
