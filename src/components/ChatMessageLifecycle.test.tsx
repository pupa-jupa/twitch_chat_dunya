// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG, type ChatMessage, type OverlayConfig } from '../types/chat';
import { ChatMessageItem } from './ChatMessage';

const message: ChatMessage = {
  id: 'timer-message', username: 'alice', displayName: 'Alice', color: '#ffffff',
  message: 'Hello chat', badges: [], emotes: [], timestamp: 1_700_000_000_000,
  isSubscriber: false, isMod: false, isVip: false, isBroadcaster: false, isAction: false,
};
const config: OverlayConfig = {
  ...DEFAULT_CONFIG, hideAfter: 1, animationIn: 'fadeIn', animationOut: 'fadeOut',
  animationSpeed: 200, eventDurationMultiplier: 2, enableParticles: false, showTimestamp: false,
};
let container: HTMLDivElement;
let root: Root;
let frames: Map<number, FrameRequestCallback>;
let nextFrame: number;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  frames = new Map();
  nextFrame = 0;
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frames.set(++nextFrame, callback);
    return nextFrame;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => { frames.delete(id); });
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => { root.unmount(); });
  container.remove();
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function render(patch: Partial<OverlayConfig> = {}, nextMessage = message, onFlowLayoutChange?: (duration: number) => void) {
  await act(async () => {
    root.render(<ChatMessageItem message={nextMessage} config={{ ...config, ...patch }} onFlowLayoutChange={onFlowLayoutChange} />);
  });
}
async function enter() {
  await act(async () => {
    const pending = [...frames.values()];
    frames.clear();
    pending.forEach(callback => callback(16));
  });
}
async function advance(ms: number) {
  await act(async () => { vi.advanceTimersByTime(ms); });
}
function shell() { return container.querySelector<HTMLDivElement>('.chat-message-flow'); }
function state() { return shell()?.dataset.messageFlowState; }

describe('message card visibility lifecycle', () => {
  const renderCat = (start: number, shown: boolean, patch: Partial<OverlayConfig> = {}) => act(async () =>
    root.render(<ChatMessageItem message={message} lifetimeStartedAt={start} documentVisible={shown}
      config={{ ...config, layoutTemplate: 'catBubble', hideAfter: 0, enableParticles: true, particleMode: 'all', ...patch }} />));

  it('does not replay cat effects after a late first frame, a tab restore or a motion change', async () => {
    const start = Date.now();
    await renderCat(start, false);
    await advance(2000);
    await renderCat(start, true);
    await enter();
    expect(state()).toBe('visible');
    expect(container.querySelector<HTMLElement>('.cat-viewport')!.style.animation).not.toContain('chatFadeIn');
    expect(container.querySelector('.chat-particle')).toBeNull();
    await renderCat(start, true, { reducedMotion: true });
    await renderCat(start, true);
    expect(container.querySelector('.chat-particle')).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('accounts for the age of a partially elapsed particle burst when motion is enabled', async () => {
    const start = Date.now();
    await renderCat(start, true, { reducedMotion: true });
    await advance(1100);
    await renderCat(start, true);
    expect(container.querySelector<HTMLElement>('.chat-particle')!.style.animationDelay).toBe('-1100ms');
    await advance(200);
    expect(container.querySelector('.chat-particle')).toBeNull();
    await renderCat(start, true, { reducedMotion: true });
    await renderCat(start, true);
    expect(container.querySelector('.chat-particle')).toBeNull();
  });

  it('limits the effect age of a restored cat to its own template', async () => {
    const start = Date.now() - 2000;
    await renderCat(start, true);
    await enter();
    expect(container.querySelector('.chat-particle')).toBeNull();
    await renderCat(start, true, { layoutTemplate: 'smsBubble' });
    expect(container.querySelectorAll('.chat-particle')).toHaveLength(15);
    expect(container.querySelector('.sms-align-left, .sms-align-right')?.getAttribute('style')).not.toContain('-2000ms');
  });

  it.each([0, 100, 200, 1299, 1300, 2500])('restores only unexpired effects when mounting a %d ms old cat', async age => {
    await renderCat(Date.now() - age, true);
    await enter();
    const animation = container.querySelector<HTMLElement>('.cat-viewport')!.style.animation;
    expect(animation.includes('chatFadeIn')).toBe(age < 200);
    if (age === 100) expect(animation).toContain('-100ms');
    expect(container.querySelectorAll('.chat-particle')).toHaveLength(age < 1300 ? 15 : 0);
    await advance(Math.max(0, 1300 - age));
    expect(container.querySelector('.chat-particle')).toBeNull();
    expect(state()).toBe('visible');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps the card preparing until its animation frame enters it', async () => {
    await render();
    expect(state()).toBe('preparing');
    expect(shell()?.style.getPropertyValue('--chat-flow-duration')).toBe('200ms');
    await enter();
    expect(state()).toBe('visible');
    expect(container.textContent).toContain('Hello chat');
  });

  it('cancels pending entry and hide work when unmounted before the first frame', async () => {
    const flow = vi.fn();
    await render({}, message, flow);
    expect(frames.size).toBe(1);
    expect(vi.getTimerCount()).toBe(1);
    await act(async () => { root.render(null); });
    expect(frames.size).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    await advance(10_000);
    expect(flow).not.toHaveBeenCalled();
  });

  it.each(['freeform', 'smsBubble', 'kikuChat', 'catBubble'] as const)('exits %s cards at the deadline and removes them after the animation grace period', async layout => {
    const flow = vi.fn();
    await render({ ...(layout === 'freeform' ? {} : { layoutTemplate: layout }) }, message, flow);
    await enter();
    await advance(999);
    expect(state()).toBe('visible');
    expect(vi.getTimerCount()).toBe(1);
    await advance(1);
    expect(state()).toBe('exiting');
    expect(vi.getTimerCount()).toBe(1);
    expect(shell()?.style.position).toBe('absolute');
    expect(shell()?.style.getPropertyValue('--chat-flow-duration')).toBe('200ms');
    expect(flow.mock.calls).toEqual([[200]]);
    await advance(249);
    expect(shell()).not.toBeNull();
    expect(vi.getTimerCount()).toBe(1);
    await advance(1);
    expect(shell()).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('cancels the only visibility timer when a cat is rescheduled and then unmounted mid-exit', async () => {
    const flow = vi.fn();
    const cat = { layoutTemplate: 'catBubble' } as const;
    await render(cat, message, flow);
    await advance(700);
    await render({ ...cat, hideAfter: 2 }, message, flow);
    expect(vi.getTimerCount()).toBe(1);
    await advance(1999);
    expect(state()).toBe('visible');
    expect(flow).not.toHaveBeenCalled();
    await advance(1);
    expect(state()).toBe('exiting');
    expect(vi.getTimerCount()).toBe(1);
    await act(async () => root.render(null));
    expect(vi.getTimerCount()).toBe(0);
    await advance(10_000);
    expect(flow.mock.calls).toEqual([[200]]);
  });

  it.each([
    { event: undefined, multiplier: 3, deadline: 1000 },
    { event: 'sub' as const, multiplier: 2, deadline: 2000 },
    { event: 'sub' as const, multiplier: 0.5, deadline: 1000 },
  ])('expires $event with multiplier $multiplier at $deadline ms', async ({ event, multiplier, deadline }) => {
    await render({ animationOut: 'none', eventDurationMultiplier: multiplier }, { ...message, systemEvent: event });
    await enter();
    await advance(deadline - 1);
    expect(state()).toBe('visible');
    await advance(1);
    expect(shell()).toBeNull();
  });

  it('keeps cards indefinitely when automatic hiding is disabled', async () => {
    await render({ hideAfter: 0 });
    await enter();
    await advance(100_000);
    expect(state()).toBe('visible');
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([{ animationOut: 'none' as const }, { animationSpeed: 0 }])('removes without an exit delay when duration is zero: %j', async patch => {
    const flow = vi.fn();
    await render(patch, message, flow);
    await enter();
    await advance(1000);
    expect(shell()).toBeNull();
    expect(flow.mock.calls).toEqual([[0]]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('uses the reduced motion duration for flow and removal', async () => {
    const flow = vi.fn();
    await render({ reducedMotion: true }, message, flow);
    await enter();
    expect(shell()?.style.getPropertyValue('--chat-flow-duration')).toBe('1ms');
    await advance(1000);
    expect(state()).toBe('exiting');
    expect(flow.mock.calls).toEqual([[1]]);
    await advance(50);
    expect(shell()).not.toBeNull();
    await advance(1);
    expect(shell()).toBeNull();
  });

  it('restarts the hide deadline when its duration changes', async () => {
    await render({ animationOut: 'none' });
    await enter();
    await advance(750);
    await render({ hideAfter: 2, animationOut: 'none' });
    await advance(1999);
    expect(state()).toBe('visible');
    await advance(1);
    expect(shell()).toBeNull();
  });

  it('does not postpone expiry for unrelated config or message text updates', async () => {
    await render({ animationOut: 'none' });
    await enter();
    await advance(750);
    await render({ animationOut: 'none', textColor: '#ff0000' }, { ...message, message: 'Edited text' });
    await advance(250);
    expect(shell()).toBeNull();
  });

  it('uses the latest flow callback without postponing expiry when its identity changes', async () => {
    const previousFlow = vi.fn();
    const nextFlow = vi.fn();
    await render({ animationOut: 'none' }, message, previousFlow);
    await enter();
    await advance(750);
    await render({ animationOut: 'none' }, message, nextFlow);
    await advance(250);
    expect(shell()).toBeNull();
    expect(previousFlow).not.toHaveBeenCalled();
    expect(nextFlow.mock.calls).toEqual([[0]]);
  });

  it('restores an expired card when automatic hiding is disabled', async () => {
    await render({ animationOut: 'none' });
    await enter();
    await advance(1000);
    expect(shell()).toBeNull();
    await render({ hideAfter: 0, animationOut: 'none' });
    expect(state()).toBe('visible');
    await advance(10_000);
    expect(state()).toBe('visible');
  });

  it('does not read the frozen exit geometry when a card expires while hidden', async () => {
    await render();
    await enter();
    const offsets = (['offsetTop', 'offsetLeft', 'offsetWidth', 'offsetHeight'] as const).map(offset =>
      vi.spyOn(HTMLElement.prototype, offset, 'get'));
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    await advance(1000);
    expect(state()).toBe('exiting');
    for (const offset of offsets) expect(offset).not.toHaveBeenCalled();
    await advance(250);
    expect(shell()).toBeNull();
  });

  it('restores an exiting card to normal flow when the hide duration changes', async () => {
    const flow = vi.fn();
    await render({}, message, flow);
    await enter();
    await advance(1000);
    expect(state()).toBe('exiting');
    await render({ hideAfter: 2 }, message, flow);
    expect(state()).toBe('visible');
    expect(shell()?.style.position).toBe('');
    await advance(1999);
    expect(state()).toBe('visible');
    await advance(1);
    expect(state()).toBe('exiting');
    expect(flow.mock.calls).toEqual([[200], [200]]);
  });

  it('gives a replacement message a fresh lifetime after the previous card expired', async () => {
    await render({ animationOut: 'none' });
    await enter();
    await advance(1000);
    await render({ animationOut: 'none' }, { ...message, id: 'replacement', message: 'New message' });
    expect(state()).toBe('visible');
    expect(shell()?.dataset.chatMessageId).toBe('replacement');
    expect(container.textContent).toContain('New message');
    await advance(999);
    expect(state()).toBe('visible');
    await advance(1);
    expect(shell()).toBeNull();
  });

  it('cancels delayed removal when unmounted during an exit', async () => {
    await render();
    await enter();
    await advance(1000);
    expect(state()).toBe('exiting');
    expect(vi.getTimerCount()).toBe(1);
    await act(async () => { root.render(null); });
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('message burst lifetimes', () => {
  const bits = { ...message, systemEvent: 'bits' as const, bitsAmount: 1000 };
  const bursts = { hideAfter: 0, enableParticles: true, particleMode: 'all' as const, enableBitsStyles: true };

  it('creates bursts after entry and clears particles and confetti at their separate deadlines', async () => {
    await render(bursts, bits);
    expect(container.querySelectorAll('.chat-particle, .confetti-piece')).toHaveLength(0);
    await enter();
    expect(container.querySelectorAll('.chat-particle')).toHaveLength(15);
    expect(container.querySelectorAll('.confetti-piece')).toHaveLength(18);
    await advance(1299);
    expect(container.querySelectorAll('.chat-particle')).toHaveLength(15);
    await advance(1);
    expect(container.querySelectorAll('.chat-particle')).toHaveLength(0);
    expect(container.querySelectorAll('.confetti-piece')).toHaveLength(18);
    await advance(299);
    expect(container.querySelectorAll('.confetti-piece')).toHaveLength(18);
    await advance(1);
    expect(container.querySelectorAll('.confetti-piece')).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('cancels all burst timers on unmount', async () => {
    await render(bursts, bits);
    await enter();
    expect(vi.getTimerCount()).toBe(2);
    await act(async () => { root.render(null); });
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([
    { mode: 'off' as const, input: message, count: 0 },
    { mode: 'roles' as const, input: message, count: 0 },
    { mode: 'roles' as const, input: { ...message, isMod: true }, count: 15 },
    { mode: 'events' as const, input: message, count: 0 },
    { mode: 'events' as const, input: bits, count: 15 },
    { mode: 'all' as const, input: message, count: 15 },
  ])('respects $mode particle eligibility with count $count', async ({ mode, input, count }) => {
    await render({ ...bursts, particleMode: mode, enableBitsStyles: false }, input);
    await enter();
    expect(container.querySelectorAll('.chat-particle')).toHaveLength(count);
    expect(vi.getTimerCount()).toBe(count > 0 ? 1 : 0);
  });

  it.each([
    { input: { ...bits, bitsAmount: 999 }, count: 0 },
    { input: { ...bits, bitsAmount: 1000 }, count: 18 },
    { input: { ...message, bitsAmount: 1000 }, count: 0 },
  ])('limits confetti to bits events at the large-cheer threshold: $count pieces', async ({ input, count }) => {
    await render({ ...bursts, enableParticles: false }, input);
    await enter();
    expect(container.querySelectorAll('.confetti-piece')).toHaveLength(count);
    expect(vi.getTimerCount()).toBe(count > 0 ? 1 : 0);
  });

  it('removes active bursts immediately when their features are disabled', async () => {
    await render(bursts, bits);
    await enter();
    await advance(200);
    await render({ ...bursts, enableParticles: false, enableBitsStyles: false }, bits);
    expect(container.querySelectorAll('.chat-particle, .confetti-piece')).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('clears active bursts and prevents new ones while explicit reduced motion is enabled', async () => {
    const effectNodes = () => container.querySelectorAll('.chat-particle, .confetti-piece');
    await render(bursts, bits);
    await enter();
    expect(effectNodes()).toHaveLength(33);
    await render({ ...bursts, reducedMotion: true }, bits);
    expect(effectNodes()).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
    await act(async () => { root.render(null); });
    await render({ ...bursts, reducedMotion: true }, { ...bits, id: 'reduced-bits' });
    await enter();
    expect(effectNodes()).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
    await act(async () => { root.render(null); });
    await render({ ...bursts, reducedMotion: false }, { ...bits, id: 'full-motion-bits' });
    await enter();
    expect(effectNodes()).toHaveLength(33);
  });

  it('stops burst work when the card disappears without an exit animation', async () => {
    await render({ ...bursts, hideAfter: 0.1, eventDurationMultiplier: 1, animationOut: 'none' }, bits);
    await enter();
    expect(vi.getTimerCount()).toBe(3);
    await advance(100);
    expect(shell()).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('clears bursts at exit and does not leave their expired nodes on a slow exit', async () => {
    await render({ ...bursts, hideAfter: 0.1, eventDurationMultiplier: 1, animationSpeed: 2000 }, bits);
    await enter();
    await advance(100);
    expect(state()).toBe('exiting');
    expect(container.querySelectorAll('.chat-particle, .confetti-piece')).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(1);
    await advance(1700);
    expect(container.querySelectorAll('.chat-particle, .confetti-piece')).toHaveLength(0);
  });
});
