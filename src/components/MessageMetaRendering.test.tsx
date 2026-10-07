// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG, type ChatMessage, type OverlayConfig } from '../types/chat';
import { resolveEffectiveOverlayConfig } from '../utils/kikuPreset';
import { ChatMessageItem } from './ChatMessage';

const message: ChatMessage = {
  id: 'metadata-message', username: 'alice', displayName: 'Alice', color: '#abcdef',
  message: 'Hello metadata', badges: [], emotes: [], timestamp: 1_700_000_000_000,
  isSubscriber: false, isMod: false, isVip: false, isBroadcaster: false, isAction: false,
};
let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.createElement('div'); document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => { root.unmount(); });
  container.remove(); vi.useRealTimers(); vi.unstubAllGlobals();
});
async function render(input: ChatMessage, patch: Partial<OverlayConfig> = {}) {
  const config = resolveEffectiveOverlayConfig({ ...DEFAULT_CONFIG, hideAfter: 0, animationIn: 'none', animationOut: 'none', ...patch });
  await act(async () => { root.render(<ChatMessageItem message={input} config={config} />); });
  await act(async () => { vi.advanceTimersByTime(32); });
}

describe('shared message metadata rendering', () => {
  it('applies event and accent effects to SMS bubbles together with configured borders', async () => {
    await render({ ...message, systemEvent: 'bits', bitsAmount: 1000 }, { layoutTemplate: 'smsBubble',
      enableBitsStyles: true, enableShimmer: true, eventCardTemplate: 'hero', heroEvents: true,
      messageBorderWidth: 3, messageBorderColor: '#123456', cornerAccent: true });
    const bubble = container.querySelector<HTMLDivElement>('.sms-bubble-shape')!;
    expect(bubble.classList.contains('special-card-shimmer')).toBe(true);
    expect(bubble.classList.contains('event-card-hero-active')).toBe(true);
    expect(bubble.classList.contains('message-corner-accent')).toBe(true);
    await render(message, { layoutTemplate: 'smsBubble', messageBorderWidth: 3, messageBorderColor: '#123456' });
    const ordinary = container.querySelector<HTMLDivElement>('.sms-bubble-shape')!;
    expect(ordinary.style.border).toContain('3px');
    expect(ordinary.style.border).toContain('rgb(18, 52, 86)');
  });
  it.each(['classicBubble', 'smsBubble', 'kikuChat'] as const)('honors custom Bits label settings in %s', async layoutTemplate => {
    await render({ ...message, systemEvent: 'bits', bitsAmount: 1000 }, {
      theme: layoutTemplate === 'kikuChat' ? 'kiku' : 'dark', layoutTemplate, enableBitsStyles: true,
      eventLabelFontSize: 14, eventLabelColor: '#112233', eventLabelBg: '#445566', eventLabelBgOpacity: 100,
      eventLabelOpacity: 75, eventLabelBorderWidth: 2, eventLabelBorderColor: '#778899',
      eventLabelTextStrokeWidth: 1, eventLabelTextStrokeColor: '#aabbcc', eventLabelGlowIntensity: 2,
      eventLabelGlowColor: '#ddeeff', eventLabelPaddingX: 7, eventLabelPaddingY: 3,
    });
    const label = container.querySelector<HTMLSpanElement>('.bits-amount-badge');
    expect(label?.textContent).toContain('1000 Bits');
    expect(label?.style.fontSize).toBe('14px');
    expect(label?.style.color).toBe('rgb(17, 34, 51)');
    expect(label?.style.background).toBe('rgb(68, 85, 102)');
    expect(label?.style.opacity).toBe('0.75');
    expect(label?.style.padding).toBe('3px 7px');
    expect(label?.style.textShadow).toContain('#ddeeff');
    expect(label?.style.getPropertyValue('-webkit-text-stroke')).toBe('1px #aabbcc');
  });

  it.each(['sub', 'resub', 'giftsub', 'massgift', 'raid'] as const)('uses shared label styling for %s', async systemEvent => {
    await render({ ...message, systemEvent, giftCount: 5 }, { eventLabelColor: '#234567', eventLabelFontSize: 15 });
    const label = container.querySelector<HTMLSpanElement>('[data-message-event-label]');
    expect(label).not.toBeNull();
    expect(label?.style.fontSize).toBe('15px');
    expect(label?.style.color).toBe('rgb(35, 69, 103)');
    if (systemEvent === 'raid') expect(label?.textContent).toContain('Рейд');
  });

  it('gives timestamps and repeat counters independent sizes, colors and effects', async () => {
    await render({ ...message, spamCount: 3 } as ChatMessage, { showTimestamp: true, messageTextOpacity: 20,
      messageTextStrokeWidth: 2, timestampFontSize: 13, timestampColor: '#223344', timestampOpacity: 95,
      repeatBadgeFontSize: 14, repeatBadgeColor: '#334455', repeatBadgeBg: '#445566', repeatBadgeBgOpacity: 100 });
    const timestamp = container.querySelector<HTMLSpanElement>('[data-message-timestamp]');
    const counter = container.querySelector<HTMLSpanElement>('[data-message-repeat-badge]');
    expect(timestamp?.style.fontSize).toBe('13px');
    expect(timestamp?.style.opacity).toBe('0.95');
    expect(timestamp?.style.color).toBe('rgb(34, 51, 68)');
    expect(timestamp?.style.textShadow).toBe('none');
    expect(counter?.textContent).toBe('x3');
    expect(counter?.style.fontSize).toBe('14px');
    expect(counter?.style.color).toBe('rgb(51, 68, 85)');
    expect(counter?.style.background).toBe('rgb(68, 85, 102)');
    expect(counter?.style.opacity).toBe('1');
    expect(counter?.style.getPropertyValue('-webkit-text-stroke')).toBe('0px transparent');
  });

  it.each(['classicBubble', 'smsBubble', 'kikuChat'] as const)('keeps metadata outside the faded message body in %s', async layoutTemplate => {
    await render({ ...message, spamCount: 3 } as ChatMessage, {
      theme: layoutTemplate === 'kikuChat' ? 'kiku' : 'dark', layoutTemplate, showTimestamp: true,
      messageTextOpacity: 20, messageTextStrokeWidth: 2, timestampOpacity: 95,
    });
    const metadata = [...container.querySelectorAll('[data-message-timestamp], [data-message-repeat-badge]')];
    expect(metadata).toHaveLength(2);
    for (const node of metadata) {
      let parent = node.parentElement;
      while (parent && parent !== container) {
        expect(parent.style.opacity).not.toBe('0.2');
        parent = parent.parentElement;
      }
    }
  });

  it('applies first-word emphasis only to the first Kiku continuation', async () => {
    await render({ ...message, message: 'Hello ' + 'longword '.repeat(35) }, { theme: 'kiku', bodyEmphasis: 'firstWord' });
    const copies = [...container.querySelectorAll('.kiku-message-copy')];
    expect(copies.length).toBeGreaterThan(1);
    const bold = copies.flatMap(copy => [...copy.querySelectorAll<HTMLSpanElement>('span')].filter(span => span.style.fontWeight === '800'));
    expect(bold.map(span => span.textContent)).toEqual(['Hello']);
  });

  it('honors SMS body text settings and motion reduction', async () => {
    await render(message, { layoutTemplate: 'smsBubble', textColor: '#123456', messageTextOpacity: 35,
      messageTextStrokeWidth: 1.5, messageTextStrokeColor: '#654321', letterSpacing: 2, textShadow: 'glow',
      glowColor: '#aabbcc', reducedMotion: true });
    const body = [...container.querySelectorAll<HTMLSpanElement>('.sms-text > span')].find(span => span.textContent === 'Hello metadata');
    expect(body?.style.color).toBe('rgb(18, 52, 86)');
    expect(body?.style.opacity).toBe('0.35');
    expect(body?.style.letterSpacing).toBe('2px');
    expect(body?.style.getPropertyValue('-webkit-text-stroke')).toBe('1.5px #654321');
    expect(body?.style.textShadow).toContain('#aabbcc');
    expect(container.querySelector<HTMLDivElement>('.sms-badge')?.style.animation).toBe('none');
    expect(container.querySelector('.sms-msg-wrapper')?.classList.contains('message-reduced-motion')).toBe(true);
  });

  it('explicitly disables mention glow when glow intensity is zero', async () => {
    await render({ ...message, message: '@alice Hello' }, { streamerName: 'alice', highlightMentions: true, textGlowIntensity: 0 });
    expect(container.querySelector<HTMLSpanElement>('.message-mention-token')?.style.textShadow).toBe('none');
  });

  it.each([['snap', 'cubic-bezier(0.2,0,0,1)'], ['arcade', 'cubic-bezier(0.34,1.56,0.64,1)']] as const)
    ('uses %s timing in the selected message animation', async (motionPreset, timing) => {
      await render(message, { animationIn: 'slideLeft', animationSpeed: 400, motionPreset });
      const wrapper = container.querySelector<HTMLDivElement>('.chat-message-flow-content > div');
      expect(wrapper?.style.animation).toBe(`chatSlideLeft 400ms ${timing} both`);
    });

  it('lets motion reduction override the selected timing and duration', async () => {
    await render(message, { animationIn: 'slideLeft', animationSpeed: 400, motionPreset: 'arcade', reducedMotion: true });
    const wrapper = container.querySelector<HTMLDivElement>('.chat-message-flow-content > div');
    expect(wrapper?.style.animation).toBe('chatSlideLeft 1ms linear both');
  });
});
