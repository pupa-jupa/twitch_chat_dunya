export interface PointerListenerTarget {
  addEventListener(type: string, listener: (event: PointerEvent) => void): void;
  removeEventListener(type: string, listener: (event: PointerEvent) => void): void;
}

/** Convert screen motion to canvas offsets in a rotated, optionally mirrored local frame. */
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
  owner?: { pointerId: number; captureTarget: Pick<HTMLElement, 'setPointerCapture' | 'releasePointerCapture' | 'hasPointerCapture'> },
): (event?: { pointerId: number }) => void {
  let active = true;
  const pointerId = owner?.pointerId;
  let captureTarget = owner?.captureTarget;
  const matches = (event: { pointerId: number }) => pointerId === undefined || event.pointerId === pointerId;
  const move = (event: PointerEvent) => {
    if (active && matches(event)) onMove(event);
  };

  const stop = (event?: { pointerId: number }) => {
    if (!active || (event && !matches(event))) return;
    active = false;
    target.removeEventListener('pointermove', move);
    target.removeEventListener('pointerup', onEnd);
    target.removeEventListener('pointercancel', onEnd);
    const capturedElement = captureTarget;
    captureTarget = undefined;
    if (capturedElement && pointerId !== undefined) {
      // The browser may already have released capture after cancellation or removal.
      try {
        if (capturedElement.hasPointerCapture(pointerId)) {
          capturedElement.releasePointerCapture(pointerId);
        }
      } catch { /* Detached capture owners need no further cleanup. */ }
    }
  };
  const onEnd = (event: PointerEvent) => stop(event);

  if (captureTarget && pointerId !== undefined) captureTarget.setPointerCapture(pointerId);
  target.addEventListener('pointermove', move);
  target.addEventListener('pointerup', onEnd);
  target.addEventListener('pointercancel', onEnd);

  return stop;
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
