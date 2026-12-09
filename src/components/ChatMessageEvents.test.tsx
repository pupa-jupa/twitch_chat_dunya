// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG, type ChatMessage, type OverlayConfig } from '../types/chat';
import { ChatMessageItem } from './ChatMessage';

const viewer: ChatMessage = {
  id: 'event-message', username: 'viewer', displayName: 'Viewer', color: '#ffffff',
  message: 'Thanks for the stream', timestamp: 100, badges: [], emotes: [],
  isSubscriber: false, isMod: false, isVip: false, isBroadcaster: false, isAction: false,
};
const base: OverlayConfig = {
  ...DEFAULT_CONFIG, hideAfter: 0, animationIn: 'none', animationOut: 'none',
  enableParticles: false, showTimestamp: false,
};
let root: Root;
let container: HTMLDivElement;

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

async function render(message: Partial<ChatMessage>, config: Partial<OverlayConfig> = {}) {
  await act(async () => root.render(<ChatMessageItem message={{ ...viewer, ...message }} config={{ ...base, ...config }} />));
  await act(async () => vi.advanceTimersByTime(16));
}

function card() {
  return container.querySelector<HTMLElement>('.message-content-layer')!.parentElement!;
}
function label() {
  return container.querySelector<HTMLElement>('[data-message-event-label]');
}

describe('Bits event tiers', () => {
  it.each([
    { amount: 1, tier: 'bits-bronze', text: '⭐ 1 Bits' },
    { amount: 99, tier: 'bits-bronze', text: '⭐ 99 Bits' },
    { amount: 100, tier: 'bits-silver', text: '⭐ 100 Bits' },
    { amount: 999, tier: 'bits-silver', text: '⭐ 999 Bits' },
    { amount: 1000, tier: 'bits-gold', text: '✨ 1000 Bits' },
    { amount: 4999, tier: 'bits-gold', text: '✨ 4999 Bits' },
    { amount: 5000, tier: 'bits-platinum', text: '💎 5000 Bits' },
  ])('renders $amount Bits with the matching tier and donation amount', async ({ amount, tier, text }) => {
    await render({ systemEvent: 'bits', bitsAmount: amount });
    expect(card().classList.contains('bits-card')).toBe(true);
    expect([...card().classList].filter(name => /^bits-(bronze|silver|gold|platinum)$/.test(name))).toEqual([tier]);
    expect(label()?.textContent).toBe(text);
    expect(label()?.dataset.messageEventLabel).toBe('bits');
    expect(container.textContent).toContain('Thanks for the stream');
  });

  it('defaults a Bits event without an amount to one bronze Bit without a large-cheer burst', async () => {
    await render({ systemEvent: 'bits' });
    expect(card().classList.contains('bits-bronze')).toBe(true);
    expect(label()?.textContent).toBe('⭐ 1 Bits');
    expect(container.querySelectorAll('.confetti-piece')).toHaveLength(0);
  });
});

describe('subscription event details', () => {
  it.each([
    { tier: 1 as const, className: null, text: '✨ Новый спонсор · Tier 1' },
    { tier: 2 as const, className: 'sub-card-tier2', text: '✨ Новый спонсор · Tier 2' },
    { tier: 3 as const, className: 'sub-card-tier3', text: '✨ Новый спонсор · Tier 3' },
  ])('preserves the tier $tier subscription label and card treatment', async ({ tier, className, text }) => {
    await render({ systemEvent: 'sub', subTier: tier });
    expect(card().classList.contains('sub-card')).toBe(true);
    expect([...card().classList].filter(name => /^sub-card-tier/.test(name))).toEqual(className ? [className] : []);
    expect(label()?.textContent).toBe(text);
  });

  it('uses Tier 1 when a new subscription has no tier metadata', async () => {
    await render({ systemEvent: 'sub' });
    expect(card().classList.contains('sub-card')).toBe(true);
    expect(label()?.textContent).toBe('✨ Новый спонсор · Tier 1');
  });

  it('includes renewal months and the paid tier together', async () => {
    await render({ systemEvent: 'resub', subTier: 2, subMonths: 12 });
    expect(label()?.textContent).toBe('🔄 Продлил · 12 мес. · Tier 2');
    expect(card().classList.contains('sub-card-tier2')).toBe(true);
    expect(label()?.dataset.messageEventLabel).toBe('resub');
  });

  it('omits the months segment when renewal metadata has no month count', async () => {
    await render({ systemEvent: 'resub' });
    expect(label()?.textContent).toBe('🔄 Продлил · Tier 1');
    expect(container.textContent).not.toContain('undefined');
  });
});

describe('gift event count boundaries', () => {
  it.each([
    { event: 'giftsub' as const, count: undefined, cardClass: 'gift-pill', text: '🎁 Подарил 1 суб' },
    { event: 'massgift' as const, count: undefined, cardClass: 'gift-pill', text: '🎁 Подарил 1 суб' },
    { event: 'massgift' as const, count: 4, cardClass: 'gift-pill', text: '🎁 Подарил 4 суб' },
    { event: 'massgift' as const, count: 5, cardClass: 'gift-legendary', text: '🏆 Легендарный меценат · 5 сабов' },
  ])('renders $event count $count as $cardClass', async ({ event, count, cardClass, text }) => {
    await render({ systemEvent: event, giftCount: count });
    expect([...card().classList].filter(name => /^gift-(pill|legendary)$/.test(name))).toEqual([cardClass]);
    expect(label()?.textContent).toBe(text);
    expect(label()?.dataset.messageEventLabel).toBe(event);
  });
});

describe('event label presentation', () => {
  it.each(['classicBubble', 'smsBubble', 'kikuChat'] as const)('updates label mode without duplicating or losing a raid in %s layout', async layoutTemplate => {
    const raid = { systemEvent: 'raid' as const };
    await render(raid, { layoutTemplate, eventLabelMode: 'text' });
    expect(container.querySelectorAll('[data-message-event-label]')).toHaveLength(1);
    expect(label()?.textContent).toBe('Рейд');
    await render(raid, { layoutTemplate, eventLabelMode: 'icon' });
    expect(label()?.textContent).toBe('🚀');
    await render(raid, { layoutTemplate, eventLabelMode: 'iconText' });
    expect(label()?.textContent).toBe('🚀 Рейд');
    expect(container.querySelectorAll('[data-message-event-label]')).toHaveLength(1);
    expect(container.textContent).toContain('Thanks for the stream');
  });

  it('removes and restores Bits decoration when its style setting changes', async () => {
    const bits = { systemEvent: 'bits' as const, bitsAmount: 100 };
    await render(bits);
    expect(card().classList.contains('bits-silver')).toBe(true);
    await render(bits, { enableBitsStyles: false });
    expect(card().classList.contains('bits-card')).toBe(false);
    expect(label()).toBeNull();
    expect(container.textContent).toContain('Thanks for the stream');
    await render(bits);
    expect(label()?.textContent).toBe('⭐ 100 Bits');
    expect(card().classList.contains('bits-silver')).toBe(true);
  });

  it('removes and restores legendary gifts when subscription styles change', async () => {
    const gift = { systemEvent: 'massgift' as const, giftCount: 5 };
    await render(gift);
    expect(card().classList.contains('gift-legendary')).toBe(true);
    await render(gift, { enableSubStyles: false });
    expect(card().classList.contains('gift-legendary')).toBe(false);
    expect(label()).toBeNull();
    expect(container.textContent).toContain('Thanks for the stream');
    await render(gift);
    expect(label()?.textContent).toBe('🏆 Легендарный меценат · 5 сабов');
    expect(card().classList.contains('gift-legendary')).toBe(true);
  });
});

describe('badge image fallbacks', () => {
  it('uses a known badge family for suffixed types and omits unknown badges', async () => {
    await render({ badges: [{ type: 'subscriber-anniversary', version: '12' }, { type: 'unknown-badge', version: '1' }] });
    const badge = container.querySelector<HTMLImageElement>('img[alt="subscriber-anniversary"]');
    expect(badge?.src).toBe('https://static-cdn.jtvnw.net/badges/v1/5d9f2208-5dd8-11e7-8513-2ff4adfae661/1');
    expect(container.querySelector('img[alt="unknown-badge"]')).toBeNull();
    expect(container.textContent).toContain('Viewer');
  });

  it('restores a loaded replacement badge in the same message slot after an image error', async () => {
    await render({ badges: [{ type: 'vip', version: '1' }] });
    const badge = container.querySelector<HTMLImageElement>('img[alt="vip"]')!;
    await act(async () => badge.dispatchEvent(new Event('error')));
    expect(badge.style.display).toBe('none');
    await render({ badges: [{ type: 'moderator', version: '1' }] });
    const next = container.querySelector<HTMLImageElement>('img[alt="moderator"]')!;
    expect(next).toBe(badge);
    await act(async () => next.dispatchEvent(new Event('load')));
    expect(next.style.display).toBe('');
    expect(next.title).toBe('moderator');
    expect(container.textContent).toContain('Thanks for the stream');
  });

  it('hides a badge whose CDN request fails while preserving the donor and event', async () => {
    await render({ systemEvent: 'sub', badges: [{ type: 'subscriber', version: '1' }] });
    const badge = container.querySelector<HTMLImageElement>('img[alt="subscriber"]')!;
    await act(async () => badge.dispatchEvent(new Event('error')));
    expect(badge.style.display).toBe('none');
    expect(label()?.textContent).toBe('✨ Новый спонсор · Tier 1');
    expect(container.textContent).toContain('Viewer');
    expect(container.textContent).toContain('Thanks for the stream');
  });
});
