import { describe, expect, it, vi } from 'vitest';
import { createConfiguratorEditStore } from './configuratorEditStore';
import { configuratorConfigReducer, createEditorState, type ConfiguratorConfigAction } from './configuratorModel';

function fixture() {
  const callbacks: FrameRequestCallback[] = [];
  const cancel = vi.fn();
  const initial = createEditorState();
  const edits = createConfiguratorEditStore(initial, fn => callbacks.push(fn) - 1, cancel);
  return { edits, callbacks, cancel, initial };
}
const radius = (n: number): ConfiguratorConfigAction =>
  ({ type: 'update', update: c => c.messageBorderRadius === n ? c : { ...c, messageBorderRadius: n } });

describe('ordered edit ownership', () => {
  it('reduces in input order, renders at most once per frame, and never replays an old callback', () => {
    const { edits, callbacks, cancel, initial } = fixture();
    const seen = vi.fn(); edits.subscribe(seen);
    for (let i = 0; i < 1000; i++) edits.range(() => edits.dispatch(radius(i % 31)));
    expect(edits.getSnapshot()).toBe(initial);
    expect(edits.current().config.messageBorderRadius).toBe(999 % 31);
    expect(callbacks).toHaveLength(1);
    callbacks[0](0);
    expect(seen).toHaveBeenCalledTimes(1);
    expect(edits.getSnapshot()).toBe(edits.current());
    edits.range(() => edits.dispatch(radius(29)));
    edits.dispatch({ type: 'import', input: { messageBorderRadius: 1 } });
    expect(cancel).toHaveBeenCalledWith(1);
    edits.range(() => edits.dispatch(radius(7)));
    callbacks[1](16);
    expect(edits.getSnapshot().config.messageBorderRadius).toBe(1);
    callbacks[2](32);
    expect(edits.getSnapshot().config.messageBorderRadius).toBe(7);
    expect(seen).toHaveBeenCalledTimes(3);
  });

  it('cancels on the last unsubscribe, does not notify former owners and resumes with the latest state', () => {
    const { edits, callbacks, cancel } = fixture();
    const a = vi.fn(), b = vi.fn(), c = vi.fn();
    const offA = edits.subscribe(a), offB = edits.subscribe(b);
    edits.range(() => edits.dispatch(radius(15)));
    offA(); expect(cancel).not.toHaveBeenCalled();
    offB(); expect(cancel).toHaveBeenCalledWith(0);
    expect(edits.getSnapshot()).toBe(edits.current());
    const offC = edits.subscribe(c);
    edits.range(() => edits.dispatch(radius(30)));
    callbacks[0](0);
    expect(edits.getSnapshot().config.messageBorderRadius).toBe(15);
    callbacks[1](16);
    expect(edits.getSnapshot().config.messageBorderRadius).toBe(30);
    expect(a).not.toHaveBeenCalled(); expect(b).not.toHaveBeenCalled(); expect(c).toHaveBeenCalledOnce();
    offC();
  });

  it('commits pending edits to their original design even if the frame arrives after a switch and reset', () => {
    const { edits, callbacks, initial } = fixture();
    const notify = vi.fn();
    edits.subscribe(notify);
    edits.range(() => edits.dispatch(radius(17)));
    edits.dispatch({ type: 'select', design: 'kiku' });
    const cats = { ...initial.config, messageBorderRadius: 17 };
    expect(edits.getSnapshot()).toEqual({ config: initial.other, other: cats });
    edits.range(() => edits.dispatch({ type: 'update', update: c => ({ ...c, fontSize: 18, channel: 'twitch' }) }));
    callbacks[0](16);
    expect(edits.getSnapshot().config).toBe(initial.other);
    edits.dispatch({ type: 'reset' });
    callbacks[1](32);
    expect(edits.getSnapshot()).toEqual({
      config: { ...initial.other, channel: 'twitch' }, other: { ...cats, channel: 'twitch' },
    });
    expect(notify).toHaveBeenCalledTimes(2);
  });

  it('matches the pure reducer for every prefix of four edit/external/frame operations', () => {
    const actions = [
      { paced: true, action: radius(1) }, { paced: true, action: radius(2) },
      { paced: true, action: { type: 'update', update: c => ({ ...c, maxMessages: 23 }) } },
      { paced: false, action: { type: 'import', input: { messageBorderRadius: 1 } } },
      { paced: false, action: { type: 'select', design: 'kiku' } },
      { paced: false, action: { type: 'select', design: 'cats' } },
      { paced: false, action: null },
    ] satisfies { paced: boolean; action: ConfiguratorConfigAction | null }[];
    let steps = 0;
    for (let word = 0; word < actions.length ** 4; word++) {
      const { edits, initial } = fixture(); edits.subscribe(() => {});
      let oracle: ReturnType<typeof configuratorConfigReducer> = initial, view = oracle, n = word;
      for (let d = 0; d < 4; d++, n = Math.floor(n / actions.length)) {
        const { paced, action } = actions[n % actions.length];
        if (action) {
          oracle = configuratorConfigReducer(oracle, action);
          if (paced) edits.range(() => edits.dispatch(action));
          else edits.dispatch(action);
        } else edits.publish();
        if (!paced) view = oracle;
        if (edits.current().config.messageBorderRadius !== oracle.config.messageBorderRadius ||
            edits.current().config.maxMessages !== oracle.config.maxMessages ||
            edits.current().config.theme !== oracle.config.theme ||
            edits.current().other.messageBorderRadius !== oracle.other.messageBorderRadius ||
            edits.current().other.maxMessages !== oracle.other.maxMessages ||
            edits.getSnapshot().other.messageBorderRadius !== view.other.messageBorderRadius ||
            edits.getSnapshot().other.maxMessages !== view.other.maxMessages ||
            edits.getSnapshot().config.messageBorderRadius !== view.config.messageBorderRadius ||
            edits.getSnapshot().config.maxMessages !== view.config.maxMessages ||
            edits.getSnapshot().config.theme !== view.config.theme)
          throw new Error(`word=${word} prefix=${d + 1}`);
        steps++;
      }
      // Compare the entire normalized transition, not only the projected fields.
      expect(edits.current()).toEqual(oracle);
    }
    expect(steps).toBe(9604);
  });
});
