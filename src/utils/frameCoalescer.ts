export interface FrameCoalescer<T> {
  schedule(value: T): void;
  flush(): void;
  dispose(): void;
}

export function createFrameCoalescer<T>(
  emit: (value: T) => void,
  requestFrame: (callback: FrameRequestCallback) => number = callback => requestAnimationFrame(callback),
  cancelFrame: (handle: number) => void = handle => cancelAnimationFrame(handle),
): FrameCoalescer<T> {
  let pending: { handle: number; value: T } | undefined;
  let disposed = false;

  const cancel = () => {
    const batch = pending;
    pending = undefined;
    if (batch) cancelFrame(batch.handle);
    return batch;
  };

  return {
    schedule(value) {
      if (disposed) return;
      if (pending) {
        pending.value = value;
        return;
      }
      const batch = { handle: 0, value };
      pending = batch;
      batch.handle = requestFrame(() => {
        if (pending !== batch) return;
        pending = undefined;
        emit(batch.value);
      });
    },
    flush() {
      const batch = cancel();
      if (batch) emit(batch.value);
    },
    dispose() {
      disposed = true;
      cancel();
    },
  };
}
