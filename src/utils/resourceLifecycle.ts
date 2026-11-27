import { createFrameCoalescer } from './frameCoalescer';

export type PointerListenerTarget = Pick<EventTarget, 'addEventListener' | 'removeEventListener'> | {
  addEventListener(type: string, listener: (event: PointerEvent) => void): void;
  removeEventListener(type: string, listener: (event: PointerEvent) => void): void;
};

interface DragOffset { x: number; y: number }

export function createDragOffsetUpdater(
  initial: DragOffset,
  project: (event: PointerEvent) => DragOffset,
  apply: (offset: DragOffset) => void,
): (event: PointerEvent) => void {
  let latest = initial;
  return event => {
    const offset = project(event);
    if (offset.x === latest.x && offset.y === latest.y) return;
    latest = offset;
    apply(offset);
  };
}

export function getPreviewDragDelta(x: number, y: number, scale: number, mirrored = false, rotationDeg = 0): { x: number; y: number } {
  const safeScale = Number.isFinite(scale) && scale > 0 ? scale : 1;
  const angle = rotationDeg * Math.PI / 180;
  const localX = x * Math.cos(angle) + y * Math.sin(angle);
  const localY = -x * Math.sin(angle) + y * Math.cos(angle);
  return { x: (mirrored ? -localX : localX) / safeScale, y: localY / safeScale };
}

export function startPointerDragSession(
  target: PointerListenerTarget,
  onMove: (event: PointerEvent) => void,
  owner?: {
    pointerId: number;
    captureTarget: Pick<Element, 'setPointerCapture' | 'releasePointerCapture' | 'hasPointerCapture'>;
    onStop?: () => void;
  },
): (event?: { pointerId: number }) => void {
  let active = true;
  const updates = createFrameCoalescer(onMove);
  const pointerId = owner?.pointerId;
  let captureTarget = owner?.captureTarget;
  const matches = (event: { pointerId: number }) => pointerId === undefined || event.pointerId === pointerId;
  const move = (event: Event) => {
    const pointer = event as PointerEvent;
    if (active && matches(pointer)) updates.schedule(pointer);
  };

  const stop = (event?: { pointerId: number }, flush = false) => {
    if (!active || (event && !matches(event))) return;
    active = false;
    target.removeEventListener('pointermove', move);
    target.removeEventListener('pointerup', onEnd);
    target.removeEventListener('pointercancel', onEnd);
    const capturedElement = captureTarget;
    captureTarget = undefined;
    try {
      if (flush) updates.flush();
    } finally {
      updates.dispose();
      if (capturedElement && pointerId !== undefined) {
        try {
          if (capturedElement.hasPointerCapture(pointerId)) {
            capturedElement.releasePointerCapture(pointerId);
          }
        } catch { }
      }
      owner?.onStop?.();
    }
  };
  const onEnd = (event: Event) => stop(event as PointerEvent, event.type === 'pointerup');

  if (captureTarget && pointerId !== undefined) captureTarget.setPointerCapture(pointerId);
  target.addEventListener('pointermove', move);
  target.addEventListener('pointerup', onEnd);
  target.addEventListener('pointercancel', onEnd);

  return event => stop(event);
}

interface KeepAliveSocket {
  readyState: number;
  send(value: string): void;
}

export function startSocketKeepAlive(
  socket: KeepAliveSocket,
  schedule: (callback: () => void, delay: number) => number = (callback, delay) => window.setInterval(callback, delay),
  clear: (handle: number) => void = handle => window.clearInterval(handle),
): () => void {
  const handle = schedule(() => {
    if (socket.readyState === 1) socket.send('PING :tmi.twitch.tv');
  }, 4 * 60 * 1000);
  let active = true;

  return () => {
    if (!active) return;
    active = false;
    clear(handle);
  };
}
