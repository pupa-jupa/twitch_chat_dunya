// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG, type ChatMessage, type OverlayConfig } from '../types/chat';
import { ChatOverlay, collapseSameUserMessages, collapseSpamMessages } from './ChatOverlay';

const baseMessage: ChatMessage = {
  id: 'first', username: 'alice', displayName: 'Alice', color: '#ffffff',
  message: 'hello', badges: [], emotes: [], timestamp: 100,
  isSubscriber: false, isMod: false, isVip: false, isBroadcaster: false, isAction: false,
};
const config: OverlayConfig = {
  ...DEFAULT_CONFIG, channel: 'test', animationIn: 'none', hideAfter: 0,
  reducedMotion: true, collapseSameUser: false, enableSpamCollapse: false,
};

function message(id: string, patch: Partial<ChatMessage> = {}): ChatMessage {
  return { ...baseMessage, id, message: id, ...patch };
}

function renderCards(messages: ChatMessage[], patch: Partial<OverlayConfig> = {}) {
  const html = renderToStaticMarkup(<ChatOverlay config={{ ...config, ...patch }} isPreview externalMessages={messages} />);
  const rendered = document.createElement('div');
  rendered.innerHTML = html;
  return [...rendered.querySelectorAll<HTMLElement>('[data-chat-message-id]')];
}

describe('overlay message pipeline', () => {
  it('filters hidden messages before taking the newest visible message limit', () => {
    const cards = renderCards([
      message('too-old'), message('visible-one'), message('visible-two'),
      message('bot', { username: 'NightBot' }), message('command', { message: '!uptime' }),
    ], { maxMessages: 2, hideBots: true, hideCommands: true });
    expect(cards.map(card => card.dataset.chatMessageId)).toEqual(['visible-two', 'visible-one']);
  });

  it('puts events and privileged users first while preserving newest-first order within a priority', () => {
    const cards = renderCards([
      message('viewer-old'), message('event', { systemEvent: 'sub' }),
      message('mod-old', { isMod: true }), message('broadcaster', { isBroadcaster: true }),
      message('subscriber', { isSubscriber: true }), message('vip', { isVip: true }),
      message('mod-new', { isMod: true }), message('viewer-new'),
    ], { priorityMode: true, maxMessages: 20 });
    expect(cards.map(card => card.dataset.chatMessageId)).toEqual([
      'event', 'broadcaster', 'mod-new', 'vip', 'mod-old', 'subscriber', 'viewer-new', 'viewer-old',
    ]);
  });

  it('retains separate event cards and their event metadata with both collapse modes enabled', () => {
    const cards = renderCards([
      message('chat', { message: 'hello hello' }),
      message('sub', { message: 'hello hello', systemEvent: 'sub' }),
      message('bits', { message: 'hello hello', systemEvent: 'bits', bitsAmount: 100 }),
      message('chat-after', { message: 'hello hello' }),
    ], { enableSpamCollapse: true, collapseSameUser: true });
    expect(cards.map(card => card.dataset.chatMessageId)).toEqual(['chat-after', 'bits', 'sub', 'chat']);
    expect(cards[1].querySelector('[data-message-event-label]')?.getAttribute('data-message-event-label')).toBe('bits');
    expect(cards[2].querySelector('[data-message-event-label]')?.getAttribute('data-message-event-label')).toBe('sub');
    expect(cards[1].querySelector('[data-message-repeat-badge]')).toBeNull();
    expect(cards[2].querySelector('[data-message-repeat-badge]')).toBeNull();
  });
});

describe('spam collapse metadata', () => {
  it('combines repeated-word deliveries and counts every occurrence with the latest identity', () => {
    const first = message('old', { message: 'Kappa Kappa', timestamp: 100,
      emotes: [{ id: '25', positions: [{ start: 0, end: 4 }, { start: 6, end: 10 }] }] });
    const next = message('new', { message: 'Kappa Kappa Kappa', timestamp: 200,
      emotes: [{ id: '25', positions: [{ start: 0, end: 4 }, { start: 6, end: 10 }, { start: 12, end: 16 }] }] });
    const result = collapseSpamMessages([first, next], true);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ id: 'new', timestamp: 200, message: 'Kappa', spamCount: 5,
      emotes: [{ id: '25', positions: [{ start: 0, end: 4 }] }] });
    expect(first.message).toBe('Kappa Kappa');
    expect(first.emotes[0].positions).toHaveLength(2);
  });

  it('rebases each emote inside the retained word using Unicode code points and leading whitespace', () => {
    const input = message('unicode', { message: '  🙂Kappa 🙂Kappa',
      emotes: [{ id: '25', positions: [{ start: 3, end: 7 }, { start: 10, end: 14 }] }] });
    const [result] = collapseSpamMessages([input], true);
    expect(result.message).toBe('🙂Kappa');
    expect(result.emotes).toEqual([{ id: '25', positions: [{ start: 1, end: 5 }] }]);
    const cards = renderCards([input], { enableSpamCollapse: true });
    expect(cards[0].querySelector('img[alt="Kappa"]')).not.toBeNull();
    expect(cards[0].textContent).toContain('🙂');
    expect(cards[0].querySelector('[data-message-repeat-badge]')?.textContent).toBe('x2');
  });

  it('does not invent an emote for retained text that had no emote at its original position', () => {
    const [result] = collapseSpamMessages([message('partial', {
      message: 'Kappa Kappa', emotes: [{ id: '25', positions: [{ start: 6, end: 10 }] }],
    })], true);
    expect(result.message).toBe('Kappa');
    expect(result.emotes).toEqual([]);
  });

  it('retains all distinct emotes embedded in the first repeated word', () => {
    const [result] = collapseSpamMessages([message('multiple', {
      message: 'Kappa🙂Pog Kappa🙂Pog',
      emotes: [
        { id: '25', positions: [{ start: 0, end: 4 }, { start: 10, end: 14 }] },
        { id: '88', positions: [{ start: 6, end: 8 }, { start: 16, end: 18 }] },
      ],
    })], true);
    expect(result.emotes).toEqual([
      { id: '25', positions: [{ start: 0, end: 4 }] },
      { id: '88', positions: [{ start: 6, end: 8 }] },
    ]);
  });

  it.each([
    ['action', { isAction: true }], ['moderator', { isMod: true }], ['VIP', { isVip: true }],
    ['subscriber', { isSubscriber: true }], ['broadcaster', { isBroadcaster: true }],
  ] as const)('keeps identical text separate when %s semantics change', (_name, patch) => {
    const first = message('normal', { message: 'same text' });
    const next = message('changed', { ...patch, message: 'same text' });
    expect(collapseSpamMessages([first, next], true)).toEqual([first, next]);
    expect(collapseSpamMessages([next, first], true)).toEqual([next, first]);
  });

  it('does not join repeated messages across an intervening different message', () => {
    const result = collapseSpamMessages([
      message('first', { message: 'hello' }), message('middle', { message: 'other' }), message('last', { message: 'hello' }),
    ], true);
    expect(result.map(item => item.id)).toEqual(['first', 'middle', 'last']);
    expect(result.every(item => item.spamCount === undefined)).toBe(true);
  });
});

describe('same-user collapse semantics', () => {
  it.each([
    ['action', { isAction: true }], ['moderator', { isMod: true }], ['VIP', { isVip: true }],
    ['subscriber', { isSubscriber: true }], ['broadcaster', { isBroadcaster: true }],
  ] as const)('keeps %s changes in separate cards so each retains its original semantics', (_name, patch) => {
    const first = message('normal');
    const next = message('changed', patch);
    expect(collapseSameUserMessages([first, next], true)).toEqual([first, next]);
    expect(collapseSameUserMessages([next, first], true)).toEqual([next, first]);
  });

  it('merges ordinary text from the same user using the latest identity without mutating deliveries', () => {
    const first = message('one', { message: 'first text' });
    const next = message('two', { message: 'second text', timestamp: 200 });
    expect(collapseSameUserMessages([first, next], true)).toEqual([
      { ...first, id: 'two', message: 'first text / second text', timestamp: 200 },
    ]);
    expect(first.message).toBe('first text');
    expect(next.message).toBe('second text');
  });

  it('keeps emote messages separate so their positions still address their own text', () => {
    const first = message('one', { message: 'hello' });
    const next = message('two', { message: '🙂 Kappa', emotes: [{ id: '25', positions: [{ start: 2, end: 6 }] }] });
    expect(collapseSameUserMessages([first, next], true)).toEqual([first, next]);
    expect(collapseSameUserMessages([next, first], true)).toEqual([next, first]);
  });

  it.each([false, true])('keeps repeat counts attached to their own text with same-user collapse (reversed=%s)', reversed => {
    const repeated = message('repeated', { message: 'hello hello' });
    const followUp = message('follow-up', { message: 'again' });
    const cards = renderCards(reversed ? [followUp, repeated] : [repeated, followUp], {
      enableSpamCollapse: true, collapseSameUser: true,
    });
    expect(cards.map(card => card.dataset.chatMessageId)).toEqual(reversed ? ['repeated', 'follow-up'] : ['follow-up', 'repeated']);
    const followUpCard = cards.find(card => card.dataset.chatMessageId === 'follow-up')!;
    const repeatedCard = cards.find(card => card.dataset.chatMessageId === 'repeated')!;
    expect(followUpCard.querySelector('[data-message-repeat-badge]')).toBeNull();
    expect(followUpCard.textContent).toContain('again');
    expect(repeatedCard.querySelector('[data-message-repeat-badge]')?.textContent).toBe('x2');
    expect(repeatedCard.textContent).toContain('hello');
    expect(repeatedCard.textContent).not.toContain('again');
  });
});

// Only the external transport is replaced; the overlay, hook and session client remain real.
class Socket {
  static instances: Socket[] = [];
  readyState = 0;
  onopen: WebSocket['onopen'] = null;
  onmessage: WebSocket['onmessage'] = null;
  onerror: WebSocket['onerror'] = null;
  onclose: WebSocket['onclose'] = null;
  send = vi.fn<(text: string) => void>();
  close = vi.fn(() => { this.readyState = 3; });
  constructor(readonly url: string) { Socket.instances.push(this); }
}

describe('overlay connection ownership', () => {
  let root: Root;
  let container: HTMLDivElement;
  beforeEach(() => {
    Socket.instances = [];
    vi.stubGlobal('WebSocket', Socket);
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });

  it.each([
    ['preview', true, undefined, 0],
    ['external preview', true, [], 0],
    ['external live overlay', false, [], 0],
    ['self-managed live overlay', false, undefined, 1],
  ] as const)('%s only creates a transport when it owns the live messages', async (_name, isPreview, external, expected) => {
    await act(async () => root.render(<ChatOverlay config={config} isPreview={isPreview} externalMessages={external === undefined ? undefined : [...external]} />));
    expect(Socket.instances).toHaveLength(expected);
    if (expected) expect(Socket.instances[0].url).toBe('wss://irc-ws.chat.twitch.tv:443');
  });

  it('closes its transport when external messages take ownership and reconnects when ownership returns', async () => {
    await act(async () => root.render(<ChatOverlay config={config} />));
    const original = Socket.instances[0];
    expect(original).toBeDefined();
    await act(async () => root.render(<ChatOverlay config={config} externalMessages={[message('external')]} />));
    expect(original.close).toHaveBeenCalledOnce();
    expect(Socket.instances).toHaveLength(1);
    expect(container.querySelector('[data-chat-message-id="external"]')).not.toBeNull();
    await act(async () => root.render(<ChatOverlay config={config} />));
    expect(Socket.instances).toHaveLength(2);
    expect(container.querySelector('[data-chat-message-id="external"]')).toBeNull();
  });
});
