export interface PointerListenerTarget {
  addEventListener(type: string, listener: (event: PointerEvent) => void): void;
  removeEventListener(type: string, listener: (event: PointerEvent) => void): void;
}

export function startPointerDragSession(
  target: PointerListenerTarget,
  onMove: (event: PointerEvent) => void,
): () => void {
  let active = true;

  const stop = () => {
    if (!active) return;
    active = false;
    target.removeEventListener('pointermove', onMove);
    target.removeEventListener('pointerup', onEnd);
    target.removeEventListener('pointercancel', onEnd);
  };
  const onEnd = () => stop();

  target.addEventListener('pointermove', onMove);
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
