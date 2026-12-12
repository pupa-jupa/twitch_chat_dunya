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
    target.removeEventListener('blur', cancel);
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
  const cancel = () => stop();

  if (captureTarget && pointerId !== undefined) {
    try { captureTarget.setPointerCapture(pointerId); }
    catch (error) {
      captureTarget = undefined;
      if (error instanceof DOMException && error.name === 'NotFoundError') {
        queueMicrotask(cancel);
        return cancel;
      }
    }
  }
  target.addEventListener('pointermove', move);
  target.addEventListener('pointerup', onEnd);
  target.addEventListener('pointercancel', onEnd);
  target.addEventListener('blur', cancel);

  return event => stop(event);
}
