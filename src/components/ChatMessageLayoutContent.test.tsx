// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG, type ChatMessage, type OverlayConfig } from '../types/chat';
import { ChatMessageItem } from './ChatMessage';
import * as messageStyles from '../utils/messageStyleEngine';

const message: ChatMessage = {
  id: 'layout-content', username: 'alice', displayName: 'Alice', color: '#3377aa',
  message: 'Hello chat', badges: [{ type: 'moderator', version: '1' }], emotes: [],
  timestamp: 1_700_000_000_000, isSubscriber: false, isMod: false, isVip: false,
  isBroadcaster: false, isAction: false,
};
const base: OverlayConfig = {
  ...DEFAULT_CONFIG, hideAfter: 0, animationIn: 'none', animationOut: 'none',
  showTimestamp: false, enableParticles: false, contrastGuard: false,
};
let container: HTMLDivElement;
let root: Root;
let frames: Map<number, FrameRequestCallback>;
let nextFrame: number;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  frames = new Map(); nextFrame = 0;
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frames.set(++nextFrame, callback); return nextFrame;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => { frames.delete(id); });
  container = document.createElement('div'); document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => { root.unmount(); });
  container.remove(); vi.unstubAllGlobals(); vi.useRealTimers();
});
async function render(patch: Partial<OverlayConfig> = {}, input = message) {
  await act(async () => { root.render(<ChatMessageItem message={input} config={{ ...base, ...patch }} />); });
}
async function enter() {
  await act(async () => {
    const pending = [...frames.values()]; frames.clear();
    pending.forEach(callback => callback(16));
  });
}
function element<T extends Element = HTMLElement>(selector: string): T {
  const result = container.querySelector<T>(selector);
  if (!result) throw new Error(`Missing ${selector}`);
  return result;
}
function body() {
  return [...element('.message-content-layer').querySelectorAll('span')]
    .find(node => node.textContent === 'Hello chat')!;
}

describe('message layout and badge placement', () => {
  it('uses the plain text template after hiding an oversized emote', async () => {
    const config = { layoutTemplate: 'kikuChat', emoteSize: 24, emoteOnlyScale: 1.75 } as const;
    const input = { ...message, message: 'Kappa', emotes: [{ id: '25', positions: [{ start: 0, end: 4 }] }] };
    await render({ ...config, showEmotes: true }, input);
    expect(element('.kiku-message').dataset.kikuLines).toBe('2');
    await render({ ...config, showEmotes: false }, input);
    expect(element('.kiku-message-copy').textContent).toBe('Kappa');
    expect(element('.kiku-message').dataset.kikuLines).toBe('1');
  });
  it('keeps whole Unicode-indexed emotes across Kiku card boundaries', async () => {
    const positions = Array.from({ length: 30 }, (_, i) => ({ start: 1 + i * 5, end: 5 + i * 5 }));
    await render({ layoutTemplate: 'kikuChat', fontSize: 18, showEmotes: true }, {
      ...message, message: '🙂' + 'Kappa'.repeat(30), emotes: [{ id: '25', positions }],
    });
    expect(container.querySelectorAll('img[alt="Kappa"]')).toHaveLength(30);
  });

  it.each([true, false])('sizes a continuation from the whole message, emote-only = %s', async only => {
    const prefix = only ? 'Kappa '.repeat(20) : 'x'.repeat(88) + ' ';
    const text = prefix + 'Kappa';
    const positions = Array.from(text.matchAll(/Kappa/g), m => ({ start: m.index, end: m.index + 4 }));
    await render({ layoutTemplate: 'kikuChat', showEmotes: true, fontSize: 14.5, emoteSize: 24, emoteOnlyScale: 1.75 },
      { ...message, message: text, emotes: [{ id: '25', positions }] });
    const cards = [...container.querySelectorAll<HTMLElement>('.kiku-message')];
    expect(cards).toHaveLength(2);
    const last = cards[1];
    expect(last.style.getPropertyValue('--kiku-emote-size')).toBe(only ? '42px' : '24px');
    expect(last.querySelector('img')?.style.height).toBe(only ? '42px' : '24px');
    expect(last.dataset.kikuLines).toBe(only ? '2' : '1');
  });

  it('keeps mention boundaries from the original text when wrapping Kiku cards', async () => {
    const config = { layoutTemplate: 'kikuChat', fontSize: 14.5, streamerName: 'alice', highlightMentions: true } as const;
    await render(config, { ...message, message: 'x'.repeat(89) + '@alice' });
    expect(container.querySelector('.message-mention-token')).toBeNull();
    await render(config, { ...message, message: 'x'.repeat(86) + ' @alice' });
    expect(container.querySelector('.message-mention-token')?.textContent).toBe('@alice');
    await render(config, { ...message, message: 'x'.repeat(83) + '-@aliceKappa',
      emotes: [{ id: '25', positions: [{ start: 90, end: 94 }] }] });
    expect(container.querySelector('.message-mention-token')).toBeNull();
    await render(config, { ...message, message: 'x'.repeat(84) + '-@alice\u0301' });
    expect(element('.message-mention-token').textContent).toBe('@alice\u0301');
  });

  it.each([['Kappa@alice @alice', 0], ['@aliceKappa @alice', 6]] as const)(
    'does not turn an emote boundary into a mention in %s', async (text, start) => {
      await render({ layoutTemplate: 'kikuChat', showEmotes: true, highlightMentions: true, streamerName: 'alice' }, {
        ...message, message: text, emotes: [{ id: '25', positions: [{ start, end: start + 4 }] }],
      });
      expect(container.querySelectorAll('.message-mention-token')).toHaveLength(1);
      expect(element('.message-mention-token').textContent).toBe('@alice');
    },
  );

  it('uses only the active template’s style path while retaining its message shell on switches', async () => {
    const resolve = vi.spyOn(messageStyles, 'resolveMessageStyle');
    try {
      await render({ layoutTemplate: 'kikuChat' });
      const shell = element('[data-chat-message-id]');
      expect(shell.textContent).toContain('Hello chat');
      expect(resolve).not.toHaveBeenCalled();
      await render({ layoutTemplate: 'smsBubble' });
      expect(element('[data-chat-message-id]')).toBe(shell);
      expect(element('.sms-text').textContent).toContain('Hello chat');
      expect(resolve).toHaveBeenCalled();
      resolve.mockClear();
      await render({ layoutTemplate: 'kikuChat' });
      expect(element('[data-chat-message-id]')).toBe(shell);
      expect(resolve).not.toHaveBeenCalled();
    } finally {
      resolve.mockRestore();
    }
  });

  it('uses one text node and no entry frame for a plain static message', async () => {
    const plain = 'Hello  chat 😀\nsecond line';
    await render({ bodyEmphasis: 'none', highlightMentions: false }, { ...message, message: plain });
    const body = element('.message-content-layer').lastElementChild!;
    expect(body.textContent).toBe(plain);
    expect(body.childNodes).toHaveLength(1);
    expect(body.firstChild?.nodeType).toBe(Node.TEXT_NODE);
    expect(frames.size).toBe(0);
  });

  it('places above-name badges on their own row ahead of the stacked username', async () => {
    await render({ usernameOnSeparateLine: true, badgePosition: 'aboveName' });
    const content = element('.message-content-layer');
    const badgeRow = content.children[0];
    expect(badgeRow.querySelector('img[alt="moderator"]')).not.toBeNull();
    expect(badgeRow.textContent).toBe('');
    expect(content.children[1].textContent).toBe('Alice');
    expect(content.children[2].textContent).toBe('Hello chat');
    expect(container.querySelectorAll('img[alt="moderator"]')).toHaveLength(1);
  });

  it('does not reserve an above-name badge row when badges are hidden', async () => {
    await render({ usernameOnSeparateLine: true, badgePosition: 'aboveName', showBadges: false });
    expect(element('.message-content-layer').children).toHaveLength(2);
    expect(element('.message-content-layer').firstElementChild?.textContent).toBe('Alice');
    expect(container.querySelector('img[alt="moderator"]')).toBeNull();
  });

  it('keeps right-position badges after the username and timestamp in a stacked header', async () => {
    await render({ usernameOnSeparateLine: true, badgePosition: 'right', showTimestamp: true });
    const header = element('.chat-username-token').parentElement!;
    expect(header.children[0].textContent).toBe('Alice');
    expect(header.children[1].getAttribute('data-message-timestamp')).toBe('true');
    expect(header.children[2].querySelector('img[alt="moderator"]')).not.toBeNull();
    expect(header.nextElementSibling?.textContent).toBe('Hello chat');
  });

  it.each([
    { border: true, padding: '2px' },
    { border: false, padding: '0px' },
  ])('uses $padding inset for a stacked body with left border $border', async ({ border, padding }) => {
    await render({ usernameOnSeparateLine: true, messageBorderLeft: border });
    expect(body().parentElement?.style.paddingLeft).toBe(padding);
    expect(body().parentElement?.style.flexWrap).toBe('wrap');
  });

  it('keeps inline content on one line even when a stacked streamer card is selected', async () => {
    await render({ layoutStyle: 'inline', layoutTemplate: 'streamerCard', usernameOnSeparateLine: true, maxMessageWidth: 55 });
    const name = element('.chat-username-token');
    expect(name.parentElement).toBe(element('.message-content-layer'));
    expect(body().parentElement).toBe(name.parentElement);
    expect(element('.chat-message-flow').style.maxWidth).toBe('100%');
  });

  it.each([
    { align: 'left' as const, left: '', right: 'auto' },
    { align: 'center' as const, left: 'auto', right: 'auto' },
    { align: 'right' as const, left: 'auto', right: '' },
  ])('anchors a constrained $align card using the matching flow margins', async ({ align, left, right }) => {
    await render({ textAlign: align, maxMessageWidth: 65 });
    const flow = element('.chat-message-flow');
    expect(flow.style.maxWidth).toBe('65%');
    expect(flow.style.marginLeft).toBe(left);
    expect(flow.style.marginRight).toBe(right);
  });

  it.each([
    { label: 'ordinary bento', patch: { layoutStyle: 'bento' as const }, input: message, width: 'calc(50% - 4px)' },
    { label: 'priority viewer', patch: { layoutTemplate: 'bentoPriority' as const }, input: message, width: 'calc(50% - 4px)' },
    { label: 'priority broadcaster', patch: { layoutTemplate: 'bentoPriority' as const }, input: { ...message, isBroadcaster: true }, width: '100%' },
    { label: 'priority event', patch: { layoutTemplate: 'bentoPriority' as const }, input: { ...message, systemEvent: 'raid' as const }, width: '100%' },
  ])('assigns $label the correct grid width', async ({ patch, input, width }) => {
    await render(patch, input);
    expect(element('.chat-message-flow--bento').style.width).toBe(width);
  });
});

describe('SMS and broadcast decoration content', () => {
  it('anchors bunny ears in the SMS username badge without a duplicate decoration image', async () => {
    await render({ layoutTemplate: 'smsBubble', messageDecorationPreset: 'bunnyEars' });
    expect(element('.sms-badge .sms-bunny-ears').tagName.toLowerCase()).toBe('svg');
    expect(element('.sms-badge').textContent).toBe('Alice');
    expect(container.querySelector('.message-decoration-asset')).toBeNull();
    expect(element('.sms-text').textContent).toBe('Hello chat');
  });

  it('renders the SMS particle burst outside the text bubble and clears it after its lifetime', async () => {
    await render({ layoutTemplate: 'smsBubble', enableParticles: true, particleMode: 'all' });
    expect(container.querySelector('.chat-particle')).toBeNull();
    await enter();
    expect(element('.sms-msg-wrapper').querySelectorAll(':scope > .chat-particle')).toHaveLength(15);
    expect(element('.sms-bubble-shape').querySelector('.chat-particle')).toBeNull();
    expect(element('.sms-text').textContent).toBe('Hello chat');
    await act(async () => { vi.advanceTimersByTime(1300); });
    expect(container.querySelector('.chat-particle')).toBeNull();
  });

  it.each([
    { label: 'SMS CSS frame', layout: 'smsBubble' as const, skin: 'cozyMug' as const, skinClass: 'message-bubble-skin-css' },
    { label: 'SMS custom frame', layout: 'smsBubble' as const, skin: 'custom' as const, skinClass: 'message-bubble-skin-frame' },
    { label: 'standard custom frame', layout: 'classicBubble' as const, skin: 'custom' as const, skinClass: 'message-bubble-skin-frame' },
  ])('keeps $label and decoration noninteractive in the broadcast view', async ({ layout, skin, skinClass }) => {
    await render({
      layoutTemplate: layout, bubbleSkinPreset: skin, bubbleSkinCustomUrl: 'https://example.com/frame.png',
      messageDecorationPreset: 'custom', messageDecorationCustomUrl: 'https://example.com/ornament.png',
      bubbleSkinOpacity: 45, messageDecorationOpacity: 63,
    });
    const frame = element('.message-bubble-skin');
    const decoration = element<HTMLImageElement>('.message-decoration-asset');
    expect(frame.tagName).toBe('DIV');
    expect(frame.classList.contains(skinClass)).toBe(true);
    expect(frame.style.opacity).toBe('0.45');
    if (skin === 'custom') expect(frame.style.backgroundImage).toBe('url("https://example.com/frame.png")');
    expect(decoration.src).toBe('https://example.com/ornament.png');
    expect(decoration.style.opacity).toBe('0.63');
    for (const asset of [frame, decoration]) {
      expect(asset.style.pointerEvents).toBe('none');
      expect(asset.style.cursor).toBe('');
      expect(asset.getAttribute('aria-hidden')).toBe('true');
      const down = new MouseEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 });
      await act(async () => { asset.dispatchEvent(down); });
      expect(down.defaultPrevented).toBe(false);
    }
    expect(element('.chat-message-flow').style.pointerEvents).toBe('');
    expect(container.textContent).toContain('Hello chat');
  });
});

describe('message body typography and Kiku pagination', () => {
  it.each([
    { label: 'Twitch color', source: 'twitch' as const, color: '#3377aa', want: 'rgb(51, 119, 170)' },
    { label: 'missing Twitch color', source: 'twitch' as const, color: '', want: 'rgb(171, 205, 239)' },
    { label: 'custom source', source: 'custom' as const, color: '#3377aa', want: 'rgb(171, 205, 239)' },
  ])('uses $label for action text and an action separator', async ({ source, color, want }) => {
    await render({ usernameColor: source, customUsernameColor: '#abcdef' }, { ...message, color, isAction: true });
    expect(body().style.color).toBe(want);
    expect(body().style.fontStyle).toBe('italic');
    expect(element('.chat-username-token').nextElementSibling?.textContent).toBe(' ');
    expect(container.textContent).toBe('Alice Hello chat');
  });

  it('combines leading-whitespace first-word emphasis with a motion-safe mention', async () => {
    await render({ bodyEmphasis: 'firstWord', highlightMentions: true, streamerName: ' ALICE ', mentionColor: '#123456', textGlowIntensity: 2, reducedMotion: true },
      { ...message, message: '  @ALICE hello' });
    const mention = element('.message-mention-token');
    expect(mention.textContent).toBe('@ALICE');
    expect(mention.style.fontWeight).toBe('800');
    expect(mention.style.color).toBe('rgb(18, 52, 86)');
    expect(mention.style.textShadow).toBe('none');
    expect(container.querySelectorAll('.message-mention-token')).toHaveLength(1);
    expect(container.textContent).toBe('Alice:   @ALICE hello');
  });

  it('retains the last emote, text and timestamp in a tall final Kiku card', async () => {
    const prefix = '🙂'.repeat(3200);
    await render({ layoutTemplate: 'kikuChat', fontSize: 18, showTimestamp: true, showEmotes: true }, {
      ...message, message: prefix + 'Kappa!', emotes: [{ id: '25', positions: [{ start: 3200, end: 3204 }] }],
    });
    const cards = [...container.querySelectorAll('.kiku-message')];
    expect(cards).toHaveLength(32);
    expect(cards.map(card => card.querySelector('.kiku-message-copy')?.textContent).join('')).toBe(prefix + '!');
    expect(cards[31].querySelector('img[alt="Kappa"]')).not.toBeNull();
    expect(cards[31].querySelector('[data-message-timestamp]')).not.toBeNull();
  });

  it('rebases Unicode emote positions onto a continuation Kiku card', async () => {
    await render({ layoutTemplate: 'kikuChat', fontSize: 14.5, highlightMentions: true, streamerName: 'alice' }, {
      ...message, message: `🙂${'x'.repeat(84)} Kappa @alice`,
      emotes: [{ id: '25', positions: [{ start: 86, end: 90 }] }],
    });
    const bodies = [...container.querySelectorAll('.kiku-message-body')];
    expect(bodies).toHaveLength(2);
    expect(bodies[0].textContent).toBe(`🙂${'x'.repeat(84)} `);
    expect(bodies[0].querySelector('img')).toBeNull();
    expect(bodies[1].querySelector<HTMLImageElement>('img[alt="Kappa"]')?.src)
      .toBe('https://static-cdn.jtvnw.net/emoticons/v2/25/default/dark/1.0');
    expect(bodies[1].querySelector('.message-mention-token')?.textContent).toBe('@alice');
    expect(bodies[1].textContent).toBe(' @alice');
  });

  it('preserves original spacing and emote coordinates when no link was removed', async () => {
    await render({ layoutTemplate: 'kikuChat', linkHandling: 'hide', showEmotes: true }, {
      ...message, message: '🙂  Kappa', emotes: [{ id: '25', positions: [{ start: 3, end: 7 }] }],
    });
    expect(element('.kiku-message-copy').textContent).toBe('🙂  ');
    expect(element('img').getAttribute('alt')).toBe('Kappa');
  });

  it('paginates sanitized Kiku text without applying stale source emote offsets', async () => {
    await render({ layoutTemplate: 'kikuChat', fontSize: 14.5, linkHandling: 'hide' }, {
      ...message, message: `https://example.com ${'x'.repeat(95)} Kappa`,
      emotes: [{ id: '25', positions: [{ start: 116, end: 120 }] }],
    });
    const bodies = [...container.querySelectorAll('.kiku-message-body')];
    expect(bodies.map(node => node.textContent)).toEqual(['x'.repeat(90), 'xxxxx Kappa']);
    expect(bodies.flatMap(node => [...node.querySelectorAll('img')])).toEqual([]);
    expect(container.textContent).not.toContain('example.com');
  });

  it('emphasizes only the first word of the complete Kiku message', async () => {
    await render({ layoutTemplate: 'kikuChat', fontSize: 14.5, bodyEmphasis: 'firstWord' }, {
      ...message, message: `Hello ${'x'.repeat(85)} continuation`,
    });
    const bodies = [...container.querySelectorAll('.kiku-message-body')];
    expect(bodies).toHaveLength(2);
    const boldWords = bodies.flatMap(node => [...node.querySelectorAll<HTMLElement>('span')])
      .filter(node => node.style.fontWeight === '800');
    expect(boldWords.map(node => node.textContent)).toEqual(['Hello']);
    expect(bodies.map(node => node.textContent).join('')).toBe(`Hello ${'x'.repeat(85)} continuation`);
  });
});
