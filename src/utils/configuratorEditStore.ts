import { configuratorConfigReducer, type ConfiguratorConfigAction, type ConfiguratorThemeTransition } from './configuratorModel';

/** The reducer runs in input order. A frame publishes a snapshot, never a delayed write. */
export function createConfiguratorEditStore(
  initial: ConfiguratorThemeTransition,
  request: (fn: FrameRequestCallback) => number = fn => requestAnimationFrame(fn),
  cancel: (id: number) => void = id => cancelAnimationFrame(id),
) {
  let current = initial, published = initial, frame: number | null = null, rangeDepth = 0;
  const listeners = new Set<() => void>();
  const publish = () => {
    if (frame !== null) cancel(frame);
    frame = null;
    if (published === current) return;
    published = current;
    for (const notify of listeners) notify();
  };
  return {
    current: () => current,
    getSnapshot: () => published,
    subscribe(notify: () => void) {
      listeners.add(notify);
      return () => {
        listeners.delete(notify);
        if (!listeners.size) publish();
      };
    },
    dispatch(action: ConfiguratorConfigAction) {
      current = configuratorConfigReducer(current, action);
      if (!rangeDepth || !listeners.size) publish();
      else if (published !== current && frame === null) {
        const id = request(() => { if (frame === id) { frame = null; publish(); } });
        frame = id;
      }
    },
    range(edit: () => void) {
      rangeDepth++;
      try { edit(); } finally { rangeDepth--; }
    },
    publish,
  };
}

export type ConfiguratorEditStore = ReturnType<typeof createConfiguratorEditStore>;
