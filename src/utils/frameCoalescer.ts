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
  let frameHandle: number | null = null;
  let pendingValue: T;
  let hasPendingValue = false;
  let disposed = false;

  const emitPending = () => {
    if (!hasPendingValue || disposed) return;
    const value = pendingValue;
    hasPendingValue = false;
    emit(value);
  };

  return {
    schedule(value) {
      if (disposed) return;
      pendingValue = value;
      hasPendingValue = true;
      if (frameHandle !== null) return;

      frameHandle = requestFrame(() => {
        frameHandle = null;
        emitPending();
      });
    },
    flush() {
      if (disposed) return;
      if (frameHandle !== null) {
        cancelFrame(frameHandle);
        frameHandle = null;
      }
      emitPending();
    },
    dispose() {
      disposed = true;
      hasPendingValue = false;
      if (frameHandle !== null) {
        cancelFrame(frameHandle);
        frameHandle = null;
      }
    },
  };
}
