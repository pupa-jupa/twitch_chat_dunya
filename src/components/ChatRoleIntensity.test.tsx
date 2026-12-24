// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG, type ChatMessage, type OverlayConfig } from '../types/chat';
import { ChatMessageItem } from './ChatMessage';

let root: Root;
let container: HTMLDivElement;
const ordinary: ChatMessage = {
  id: 'role-intensity', username: 'viewer', displayName: 'Viewer', message: 'Hello chat',
  timestamp: 100, badges: [], emotes: [], color: '#ff8800',
  isBroadcaster: false, isMod: false, isSubscriber: false, isVip: false, isAction: false,
};
const base: OverlayConfig = {
  ...DEFAULT_CONFIG, hideAfter: 0, animationIn: 'none', animationOut: 'none',
  reducedMotion: false, messageBg: '#112233', messageBgOpacity: 100,
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => window.setTimeout(() => callback(16), 16));
  vi.stubGlobal('cancelAnimationFrame', (id: number) => window.clearTimeout(id));
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function render(patch: Partial<OverlayConfig>, messagePatch: Partial<ChatMessage>) {
  await act(async () => root.render(<ChatMessageItem config={{ ...base, ...patch }} message={{ ...ordinary, ...messagePatch }} />));
  await act(async () => vi.advanceTimersByTime(16));
}

const bubble = () => container.querySelector<HTMLElement>('.message-content-layer')!.parentElement!;

describe('role styling disabled through intensity', () => {
  it.each(['solid', 'glass', 'gradient'] as const)('uses the highest enabled role on both cat bubbles with %s fill', async mode => {
    const config = {
      layoutTemplate: 'catBubble', bubbleBackgroundMode: mode, usernamePillOpacity: 50,
      enableModStyles: true, highlightMods: true, highlightVips: true, highlightSubs: true,
      modHighlightColor: '#112244', vipHighlightColor: '#553322', subHighlightColor: '#336699',
    } as const;
    await render(config, { isMod: true, isSubscriber: true });
    expect(bubble().style.background).toBe('rgb(17, 34, 68)');
    expect(container.querySelector<HTMLElement>('.cat-name')!.style.background).toBe('rgba(17, 34, 68, 0.5)');
    await render(config, { isVip: true, isSubscriber: true });
    expect(bubble().style.background).toBe('rgb(85, 51, 34)');
    await render(config, { isSubscriber: true, systemEvent: 'sub' });
    expect(bubble().style.background).toBe('rgb(51, 102, 153)');
    await render({ ...config, bubbleBackgroundMode: 'none' }, { isMod: true });
    expect(bubble().style.background).toBe('transparent');
    expect(container.querySelector<HTMLElement>('.cat-name')!.style.background).toBe('rgba(17, 34, 68, 0.5)');
  });
  it.each([
    { role: 'moderator', message: { isMod: true, badges: [{ type: 'moderator', version: '1' }] }, className: 'mod-card' },
    { role: 'broadcaster', message: { isBroadcaster: true, badges: [{ type: 'broadcaster', version: '1' }] }, className: 'broadcaster-card' },
  ])('suspends the $role card and restores its saved enable preference', async ({ message, className }) => {
    await render({}, message);
    expect(bubble().classList.contains(className)).toBe(true);
    await render({ roleStyleIntensity: 'off' }, message);
    expect(bubble().classList.contains(className)).toBe(false);
    expect(bubble().classList.contains('special-card-shimmer')).toBe(false);
    expect(container.querySelector('.chat-username-token')!.textContent).toBe('Viewer');
    expect(container.querySelector(`img[alt="${message.badges[0].type}"]`)).not.toBeNull();
    expect(container.querySelector<HTMLElement>('.chat-username-token')!.style.background).not.toContain('linear-gradient');
    await render({ roleStyleIntensity: 'medium' }, message);
    expect(bubble().classList.contains(className)).toBe(true);
  });

  it.each([
    { role: 'subscriber', message: { isSubscriber: true }, color: 'rgb(68, 85, 102)' },
    { role: 'moderator', message: { isMod: true }, color: 'rgb(119, 136, 153)' },
    { role: 'VIP', message: { isVip: true }, color: 'rgb(170, 187, 204)' },
  ])('suspends the manual $role background without discarding its stored color', async ({ message, color }) => {
    const highlights = {
      enableModStyles: false, highlightSubs: true, highlightMods: true, highlightVips: true,
      subHighlightColor: '#445566', modHighlightColor: '#778899', vipHighlightColor: '#aabbcc',
    };
    await render(highlights, message);
    expect(bubble().style.background).toBe(color);
    await render({ ...highlights, roleStyleIntensity: 'off' }, message);
    expect(bubble().style.background).toBe('rgb(17, 34, 51)');
    await render(highlights, message);
    expect(bubble().style.background).toBe(color);
  });

  it('uses the configured border color while a role-sourced accent is disabled', async () => {
    const config = { accentColorSource: 'role' as const, messageBorderColor: '#334455', enableModStyles: false };
    await render({ ...config, roleStyleIntensity: 'off' }, { isMod: true });
    expect(bubble().style.getPropertyValue('--message-accent-color')).toBe('#334455');
    expect(bubble().classList.contains('message-accent-role')).toBe(false);
    await render(config, { isMod: true });
    expect(bubble().classList.contains('message-accent-role')).toBe(true);
    expect(bubble().style.getPropertyValue('--message-accent-color')).not.toBe('#334455');
  });

  it('suspends the role rainbow and restores it when roles are enabled again', async () => {
    await render({ enableRainbowBorder: true, roleStyleIntensity: 'off' }, { isVip: true });
    expect(bubble().classList.contains('rainbow-border-active')).toBe(false);
    await render({ enableRainbowBorder: true }, { isVip: true });
    expect(bubble().classList.contains('rainbow-border-active')).toBe(true);
  });

  it('clears a live role particle burst when role styling is disabled', async () => {
    const config = { enableParticles: true, particleMode: 'roles' as const };
    await render(config, { isMod: true });
    expect(container.querySelectorAll('.chat-particle')).toHaveLength(15);
    await render({ ...config, roleStyleIntensity: 'off' }, { isMod: true });
    expect(container.querySelectorAll('.chat-particle')).toHaveLength(0);
  });

  it.each(['all', 'events'] as const)('preserves explicitly selected %s particles when role styling is off', async particleMode => {
    await render({ enableParticles: true, particleMode, roleStyleIntensity: 'off' }, { systemEvent: 'sub', isSubscriber: true });
    expect(container.querySelectorAll('.chat-particle')).toHaveLength(15);
  });

  it.each(['all', 'events'] as const)('does not replay an expired %s burst when role styling changes', async particleMode => {
    const config = { enableParticles: true, particleMode };
    const event = { systemEvent: 'sub' as const, isSubscriber: true };
    await render(config, event);
    await act(async () => vi.advanceTimersByTime(1300));
    expect(container.querySelectorAll('.chat-particle')).toHaveLength(0);
    await render({ ...config, roleStyleIntensity: 'off' }, event);
    expect(container.querySelectorAll('.chat-particle')).toHaveLength(0);
  });

  it.each(['all', 'events'] as const)('keeps the existing %s burst deadline when role styling changes', async particleMode => {
    const config = { enableParticles: true, particleMode };
    const event = { systemEvent: 'sub' as const, isSubscriber: true };
    await render(config, event);
    await act(async () => vi.advanceTimersByTime(500));
    await render({ ...config, roleStyleIntensity: 'off' }, event);
    expect(container.querySelectorAll('.chat-particle')).toHaveLength(15);
    await act(async () => vi.advanceTimersByTime(784));
    expect(container.querySelectorAll('.chat-particle')).toHaveLength(0);
  });

  it('keeps a role burst deadline when changing between enabled intensity choices', async () => {
    const config = { enableParticles: true, particleMode: 'roles' as const };
    await render(config, { isMod: true });
    await act(async () => vi.advanceTimersByTime(500));
    await render({ ...config, roleStyleIntensity: 'low' }, { isMod: true });
    await act(async () => vi.advanceTimersByTime(784));
    expect(container.querySelectorAll('.chat-particle')).toHaveLength(0);
  });

  it.each([
    { event: 'sub' as const, className: 'sub-card' },
    { event: 'bits' as const, className: 'bits-card' },
  ])('preserves the independently enabled $event event card while roles are off', async ({ event, className }) => {
    await render({ roleStyleIntensity: 'off' }, { systemEvent: event, isSubscriber: true, bitsAmount: 100 });
    expect(bubble().classList.contains(className)).toBe(true);
    expect(bubble().classList.contains('special-card-shimmer')).toBe(true);
    expect(container.querySelector('[data-chat-message-id]')!.textContent).toContain('Viewer');
  });

  it('keeps a Bits event accent and confetti when the donor also has a disabled moderator role', async () => {
    await render({ roleStyleIntensity: 'off', accentColorSource: 'role' }, {
      systemEvent: 'bits', bitsAmount: 1000, isMod: true,
    });
    expect(bubble().classList.contains('mod-card')).toBe(false);
    expect(bubble().classList.contains('bits-card')).toBe(true);
    expect(bubble().classList.contains('message-accent-role')).toBe(true);
    expect(bubble().style.getPropertyValue('--message-accent-color')).toBe('#ffb900');
    expect(container.querySelectorAll('.confetti-piece')).toHaveLength(18);
  });
});
