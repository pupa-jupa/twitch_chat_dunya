// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG, type ChatMessage, type OverlayConfig } from '../types/chat';
import { ChatOverlay, collapseSameUserMessages, collapseSpamMessages } from './ChatOverlay';
import { makeCatDemo } from './DemoMessages';
import { useCatThemeSwitch } from '../hooks/useCatThemeSwitch';
import * as layers from '../utils/kikuLayers';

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
  it('shows all four pearl animals in the opening demo, with local artwork only', () => {
    const cards = renderCards(makeCatDemo(), { layoutTemplate: 'catBubble' });
    const pets = cards.map(card => card.querySelector('.cat-head svg.pearl-pet')!);
    expect(pets.map(pet => pet.classList[1]).sort()).toEqual(['bear', 'bunny', 'kitten', 'puppy']);
    for (const pet of pets) {
      expect(pet.getAttribute('viewBox')).toBe('0 0 120 104');
      expect(pet.querySelector('script, image, foreignObject, .bonnet')).toBeNull();
      expect(pet.querySelectorAll('.eye .pupil')).toHaveLength(2);
      expect(pet.querySelectorAll('.eye .blink-lid')).toHaveLength(2);
    }
  });

  it('ships all four new year portraits, with matching viewer slots and no remote resources', () => {
    const samples = makeCatDemo();
    const classic = renderCards(samples, { layoutTemplate: 'catBubble' });
    const winter = renderCards(samples, { layoutTemplate: 'catBubble', catTheme: 'newyear' });
    const pets = winter.map(card => card.querySelector('.cat-head svg.pearl-pet')!);
    expect(pets.map(pet => pet.classList[1]).sort()).toEqual(['fox', 'penguin', 'polar-bear', 'reindeer']);
    for (const [i, pet] of pets.entries()) {
      expect(pet.classList.contains(classic[i].querySelector('.pearl-pet')!.classList[1])).toBe(true);
      expect(pet.getAttribute('viewBox')).toBe('0 0 120 104');
      expect(pet.querySelector('script, image, foreignObject, [href]')).toBeNull();
      expect(pet.querySelectorAll('.eye .blink-lid')).toHaveLength(2);
      expect(pet.closest('[data-cat-theme]')?.getAttribute('data-cat-theme')).toBe('newyear');
      for (const selector of ['.cat-name', '.message-content-layer']) {
        expect(winter[i].querySelector(selector)!.textContent).toBe(classic[i].querySelector(selector)!.textContent);
      }
    }
  });

  it.each(['pearl', 'newyear'] as const)('keeps the same %s animal for repeat viewers with independent gradients and eye masks', catTheme => {
    const cards = renderCards([message('one'), message('two', { username: 'Alice', displayName: 'ALICE' })],
      { layoutTemplate: 'catBubble', catTheme });
    const pets = cards.map(card => card.querySelector('.pearl-pet')!);
    expect(pets[0].getAttribute('class')).toBe(pets[1].getAttribute('class'));
    const seen = new Set<string>();
    for (const pet of pets) {
      const ids = [...pet.querySelectorAll('[id]')].map(node => node.id);
      expect(ids.length).toBeGreaterThan(0);
      for (const id of ids) {
        expect(seen.has(id)).toBe(false);
        seen.add(id);
      }
      for (const [, ref] of pet.innerHTML.matchAll(/url\(#([^)]+)\)/gu)) expect(ids).toContain(ref);
    }
  });

  it.each(['beforeName', 'right', 'aboveName'] as const)('places a requested badge %s inside the cat name cloud', badgePosition => {
    const [card] = renderCards([message('viewer', { badges: [{ type: 'vip', version: '1' }] })], {
      layoutTemplate: 'catBubble', badgePosition, showBadges: true,
    });
    const name = card.querySelector('.cat-name')!;
    const badge = name.querySelector('img[alt="vip"]')!;
    const token = name.querySelector('.chat-username-token')!;
    expect(badge).not.toBeNull();
    if (badgePosition === 'aboveName') expect(name.querySelector(':scope > div')?.contains(badge)).toBe(true);
    else expect((badgePosition === 'right' ? token.nextElementSibling : token.previousElementSibling)?.contains(badge)).toBe(true);
  });

  it.each([false, true])('respects both cloud opacities independently of role styling (moderator=%s)', isMod => {
    const [card] = renderCards([message('first', { isMod })], {
      layoutTemplate: 'catBubble', usernamePill: false, usernamePillOpacity: 23, messageBgOpacity: 83,
    });
    const background = (selector: string) => card.querySelector<HTMLElement>(selector)?.style.background;
    expect(background('.cat-name')).toContain('0.23');
    expect(background('.cat-speech')).toContain('0.83');
  });

  it('keeps the cat, name, Unicode emote and event details together even in a long message', () => {
    const tail = 'ОченьДлинноеСлово'.repeat(22);
    const [card] = renderCards([message('emote', {
      message: '😸 Kappa ' + tail, displayName: '<Мурчалкин>', systemEvent: 'bits', bitsAmount: 120,
      emotes: [{ id: '25', positions: [{ start: 2, end: 6 }] }], isAction: true,
    })], { layoutTemplate: 'catBubble', showTimestamp: true });
    expect(card.querySelectorAll('.cat-head')).toHaveLength(1);
    expect(card.querySelector('.cat-name')?.textContent).toBe('<Мурчалкин>');
    const body = card.querySelector('.cat-speech')!;
    expect(body.textContent).toContain('😸');
    expect(body.textContent).toContain(tail);
    expect(body.querySelector('img[alt="Kappa"]')).not.toBeNull();
    expect(body.querySelector('[data-message-event-label]')?.textContent).toContain('120 Bits');
    expect(body.querySelector('[data-message-timestamp]')).not.toBeNull();
  });

  it('prepares a custom skin once for the whole set of rows and not for an absent skin layer', () => {
    const asset = '  https://example.invalid/custom-bubble.webp  ';
    const messages = Array.from({ length: 8 }, (_, index) => message(String(index)));
    const rawTrim = String.prototype.trim;
    let preparations = 0;
    const trim = vi.spyOn(String.prototype, 'trim').mockImplementation(function(this: string) {
      if (String(this) === asset) preparations++;
      return rawTrim.call(this);
    });
    try {
      const custom = { bubbleSkinPreset: 'custom' as const, bubbleSkinCustomUrl: asset };
      renderCards([], custom);
      renderCards(messages, { ...custom, layoutTemplate: 'kikuChat' });
      renderCards(messages, { ...custom, bubbleSkinPreset: 'none' });
      expect(preparations).toBe(0);
      const cards = renderCards(messages, custom);
      expect(cards).toHaveLength(8);
      for (const card of cards) expect(card.querySelector<HTMLElement>('.message-bubble-skin')?.style.backgroundImage)
        .toBe('url("https://example.invalid/custom-bubble.webp")');
      expect(preparations).toBe(1);
    } finally { trim.mockRestore(); }
  });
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
    vi.restoreAllMocks();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('switches the visible theme without restarting IRC and remembers the opt-in preference', async () => {
    const cats: OverlayConfig = { ...config, layoutTemplate: 'catBubble' };
    function Live() {
      const active = useCatThemeSwitch(cats, 'appearance-test');
      return <div data-theme={active.catTheme}><ChatOverlay config={active} /></div>;
    }
    const change = (event: Event) => act(async () => { window.dispatchEvent(event); });
    const theme = () => container.firstElementChild?.getAttribute('data-theme');
    localStorage.setItem('appearance-test', 'unknown');
    await act(async () => root.render(<Live />));
    expect(theme()).toBe('pearl');
    await change(new KeyboardEvent('keydown', { key: '2', ctrlKey: true }));
    expect(theme()).toBe('pearl');
    await change(new KeyboardEvent('keydown', { key: '2' }));
    expect(theme()).toBe('newyear');
    await change(new KeyboardEvent('keydown', { code: 'Numpad1' }));
    expect(theme()).toBe('pearl');
    await change(new MouseEvent('dblclick'));
    expect(theme()).toBe('newyear');
    expect(Socket.instances).toHaveLength(1);
    expect(Socket.instances[0].close).not.toHaveBeenCalled();
    await act(async () => root.render(null));
    await change(new KeyboardEvent('keydown', { key: '1' }));
    expect(localStorage.getItem('appearance-test')).toBe('newyear');
    await act(async () => root.render(<Live />));
    expect(theme()).toBe('newyear');
    localStorage.removeItem('appearance-test');
  });

  it('alternates individual cats and keeps each side through arrivals, removal and overflow', async () => {
    const render = async (ids: string[], catSide: OverlayConfig['catSide'] = 'alternate') => {
      await act(async () => root.render(<ChatOverlay
        config={{ ...config, layoutTemplate: 'catBubble', maxMessages: 3, catSide }}
        isPreview externalMessages={ids.map(id => message(id, { message: 'мяу' }))} />));
      return [...container.querySelectorAll('[data-chat-message-id]')].reverse().map(card =>
        [card.getAttribute('data-chat-message-id'), card.querySelector('[data-cat-side]')?.getAttribute('data-cat-side')]);
    };
    expect(await render(['a', 'b', 'c'])).toEqual([['a', 'left'], ['b', 'right'], ['c', 'left']]);
    const cat = container.querySelector('[data-chat-message-id="b"] .cat-head');
    expect(await render(['a', 'b', 'c', 'd'])).toEqual([['b', 'right'], ['c', 'left'], ['d', 'right']]);
    expect(container.querySelector('[data-chat-message-id="b"] .cat-head')).toBe(cat);
    expect(await render(['b', 'd', 'e'])).toEqual([['b', 'right'], ['d', 'right'], ['e', 'left']]);
    expect(await render(['b', 'd', 'e'], 'left')).toEqual([['b', 'left'], ['d', 'left'], ['e', 'left']]);
    expect(await render(['b', 'd', 'e'], 'right')).toEqual([['b', 'right'], ['d', 'right'], ['e', 'right']]);
    expect(await render(['b', 'd', 'e'])).toEqual([['b', 'right'], ['d', 'right'], ['e', 'left']]);
    expect(await render([])).toEqual([]);
    expect(await render(['first'])).toEqual([['first', 'left']]);
    expect(Socket.instances).toHaveLength(0);
  });

  it('places cats in arrival order even if priority, filters or the history limit change', async () => {
    const all = ['a', 'b', 'c', 'd', 'e'].map(id => message(id, { isSubscriber: id === 'c' }));
    const render = async (limit: number, priorityMode = true) => {
      await act(async () => root.render(<ChatOverlay isPreview externalMessages={all}
        config={{ ...config, layoutTemplate: 'catBubble', maxMessages: limit, priorityMode }} />));
      return [...container.querySelectorAll<HTMLElement>('[data-cat-side]')].map(row =>
        row.closest<HTMLElement>('[data-chat-message-id]')!.dataset.chatMessageId! + row.dataset.catSide);
    };
    expect(await render(4)).toEqual(['cright', 'eright', 'dleft', 'bleft']);
    expect(await render(5, false)).toEqual(['eright', 'dleft', 'cright', 'bleft', 'aright']);
    expect(await render(5)).toEqual(['cright', 'eright', 'dleft', 'bleft', 'aright']);
  });

  it('keeps cat expiry tied to delivery across motion and event settings', async () => {
    vi.useFakeTimers();
    const messages = [message('a')];
    const render = (patch: Partial<OverlayConfig>) => act(async () => root.render(
      <ChatOverlay externalMessages={messages} config={{ ...config, layoutTemplate: 'catBubble',
        animationOut: 'none', hideAfter: 1, ...patch }} />,
    ));
    await render({});
    await act(async () => vi.advanceTimersByTime(650));
    await render({ animationSpeed: 137 });
    await act(async () => vi.advanceTimersByTime(350));
    expect(container.querySelector('.cat-head')).toBeNull();
    await render({ reducedMotion: false, animationOut: 'fadeOut', eventDurationMultiplier: 5 });
    expect(container.querySelector('.cat-head')).toBeNull();
    await render({ hideAfter: 0 });
    expect(container.querySelector('.cat-head')).toBeTruthy();
  });

  it('resizes oversized cat cards when content or available height changes and releases the observer', async () => {
    const disconnect = vi.fn();
    const observe = vi.fn();
    let resize!: () => void;
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: () => void) { resize = callback; }
      observe = observe;
      disconnect = disconnect;
    });
    await act(async () => root.render(<ChatOverlay config={{ ...config, layoutTemplate: 'catBubble' }}
      isPreview externalMessages={[message('long', { message: 'мяу'.repeat(160) })]} />));
    const viewport = container.querySelector<HTMLElement>('.cat-viewport')!;
    const row = container.querySelector<HTMLElement>('.cat-row')!;
    const list = container.querySelector<HTMLElement>('.cat-list')!;
    const shell = container.querySelector<HTMLElement>('[data-chat-message-id]')!;
    expect(observe).toHaveBeenCalledWith(list);
    expect(observe).toHaveBeenCalledWith(row);
    let top = 0, available = 400;
    Object.defineProperty(list, 'clientHeight', { get: () => available });
    Object.defineProperty(shell, 'offsetTop', { get: () => top });
    Object.defineProperty(viewport, 'clientHeight', { get: () => available });
    Object.defineProperty(row, 'offsetHeight', { value: 800 });
    shell.style.transform = 'translateY(575px)';
    resize();
    expect(viewport.hasAttribute('data-cropped')).toBe(false);
    expect(row.style.scale).toBe('0.5');
    top = -35;
    resize();
    expect(viewport.hasAttribute('data-cropped')).toBe(true);
    top = 35;
    resize();
    expect(viewport.hasAttribute('data-cropped')).toBe(true);
    top = 0;
    available = 900;
    resize();
    expect(viewport.hasAttribute('data-cropped')).toBe(false);
    expect(row.style.scale).toBe('');
    await act(async () => root.render(null));
    expect(disconnect).toHaveBeenCalled();
    top = -200;
    available = 300;
    resize();
    expect(viewport.hasAttribute('data-cropped')).toBe(false);
    expect(row.style.scale).toBe('');
  });

  it('clears measured scale and clipping when switching the same message from cats to SMS', async () => {
    const messages = [message('same', { message: 'Ж'.repeat(490) })];
    const render = (layoutTemplate: OverlayConfig['layoutTemplate']) => act(async () =>
      root.render(<ChatOverlay config={{ ...config, layoutTemplate }} isPreview externalMessages={messages} />));
    await render('catBubble');
    container.querySelector<HTMLElement>('.cat-row')!.style.scale = '.5';
    container.querySelector('.cat-viewport')!.setAttribute('data-cropped', '');
    await render('smsBubble');
    expect(container.querySelector<HTMLElement>('.chat-message-flow-content')!.style.scale).toBe('');
    expect(container.querySelector('[data-cropped]')).toBeNull();
  });

  it('keeps full history without ResizeObserver and sizes cards on a window resize', async () => {
    vi.stubGlobal('ResizeObserver', undefined);
    const messages = Array.from({ length: 8 }, (_, i) => message(String(i)));
    await act(async () => root.render(<ChatOverlay isPreview externalMessages={messages}
      config={{ ...config, layoutTemplate: 'catBubble', maxMessages: 8, reducedMotion: true }} />));
    expect(container.querySelectorAll('.cat-row')).toHaveLength(8);
    const row = container.querySelector<HTMLElement>('.cat-row')!;
    const viewport = row.parentElement!;
    let height = 200;
    Object.defineProperty(container.querySelector('.cat-list')!, 'clientHeight', { get: () => height });
    Object.defineProperty(viewport, 'clientHeight', { get: () => height });
    Object.defineProperty(row, 'offsetHeight', { value: 400 });
    window.dispatchEvent(new Event('resize'));
    expect(row.style.scale).toBe('0.5');
    height = 400;
    window.dispatchEvent(new Event('resize'));
    expect(row.style.scale).toBe('');
    await act(async () => root.render(null));
    height = 100;
    window.dispatchEvent(new Event('resize'));
    expect(row.style.scale).toBe('');
  });

  it('keeps the DOM bounded across expiry, reveals a longer event and refills on resize', async () => {
    vi.useFakeTimers();
    let height = 450, active = 0, peak = 0;
    let resize!: () => void;
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(function (this: Element) {
      return this.matches('.cat-list') ? height : 100;
    });
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(100);
    vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) {
      return 100 * [...this.parentElement!.children].indexOf(this);
    });
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: () => void) { resize = callback; active++; }
      observe(element: Element) {
        if (element.matches('.cat-list')) peak = Math.max(peak, element.childElementCount);
      }
      disconnect() { active--; }
    });
    const render = (messages: ChatMessage[]) => act(async () => root.render(<ChatOverlay isPreview
      config={{ ...config, layoutTemplate: 'catBubble', maxMessages: 200, animationOut: 'none',
        hideAfter: 1, eventDurationMultiplier: 3 }} externalMessages={messages} />));
    const batch = (prefix: string) => Array.from({ length: 200 }, (_, i) => message(prefix + i));
    const seen = () => [...container.querySelectorAll('.cat-viewport:not([data-cropped])')].map(el =>
      el.closest<HTMLElement>('[data-chat-message-id]')?.dataset.chatMessageId);
    const messages = batch('a');
    messages[0].systemEvent = 'raid';
    await render(messages);
    expect(seen()).toEqual(['a199', 'a198', 'a197', 'a196']);
    expect(peak).toBeLessThanOrEqual(8);
    await act(async () => vi.advanceTimersByTime(1100));
    expect(seen()).toEqual(['a0']);
    await act(async () => vi.advanceTimersByTime(1900));
    expect(seen()).toEqual([]);
    await render(batch('b'));
    expect(peak).toBeLessThanOrEqual(8);
    expect(seen()).toHaveLength(4);
    height = 1610;
    await act(async () => resize());
    expect(seen()).toHaveLength(16);
    await render([]);
    peak = 0;
    height = 450;
    await render(batch('c'));
    expect(peak).toBeLessThanOrEqual(8);
    expect(seen()).toHaveLength(4);
    height = 250;
    await act(async () => resize());
    expect(seen()).toHaveLength(2);
    expect(active).toBe(1);
    await render([]);
    await act(async () => root.render(null));
    expect(active).toBe(0);
  });

  it.each(['top-to-bottom', 'bottom-to-top'] as const)('hides a partial Kiku card and restores it on resize (%s)', async direction => {
    const cards = [message('older'), message('latest')];
    let height = 160;
    vi.stubGlobal('ResizeObserver', undefined);
    await act(async () => root.render(<ChatOverlay config={{ ...config, theme: 'kiku', layoutTemplate: 'kikuChat', direction,
      animationIn: 'none', animationOut: 'none', reducedMotion: true }} externalMessages={cards}/>));
    const list = container.querySelector('.kiku-message-list')!;
    const [first, last] = list.children;
    Object.defineProperty(list, 'clientHeight', { get: () => height });
    for (const [index, node] of [first, last].entries()) {
      Object.defineProperty(node, 'offsetHeight', { value: 120 });
      Object.defineProperty(node, 'offsetTop', { get: () => direction === 'top-to-bottom' ? index * 120 : height - (index + 1) * 120 });
    }
    await act(async () => { window.dispatchEvent(new Event('resize')); });
    expect(first.hasAttribute('data-kiku-clipped')).toBe(false);
    expect(last.hasAttribute('data-kiku-clipped')).toBe(true);
    height = 60;
    await act(async () => { window.dispatchEvent(new Event('resize')); });
    expect((first.firstElementChild as HTMLElement).style.scale).toBe('0.5');
    expect(first.hasAttribute('data-kiku-clipped')).toBe(false);
    height = 245;
    await act(async () => { window.dispatchEvent(new Event('resize')); });
    expect(last.hasAttribute('data-kiku-clipped')).toBe(false);
    expect((first.firstElementChild as HTMLElement).style.scale).toBe('');
  });

  it('moves the Kiku scene without rebuilding each card and still applies card edits', async () => {
    const order = vi.spyOn(layers, 'getKikuLayerOrder');
    const cards = [message('older'), message('latest')];
    const render = (patch: Partial<OverlayConfig>) => act(async () => {
      root.render(<ChatOverlay config={{ ...config, theme: 'kiku', layoutTemplate: 'kikuChat', ...patch }}
        isPreview externalMessages={cards} />);
    });
    const cardPaints = () => order.mock.calls.filter(([scope]) => scope === 'card').length;
    await render({});
    expect(cardPaints()).toBeGreaterThanOrEqual(2);
    order.mockClear();
    await render({ kikuChatOffsetX: 18, kikuFrameOffsetY: -5 });
    expect(container.querySelector('[data-kiku-composition]')?.getAttribute('transform')).toBe('translate(0 -5)');
    expect(container.querySelector('[data-kiku-layer="chat"] foreignObject')?.getAttribute('x')).toBe('288');
    expect(cardPaints()).toBe(0);
    await render({ kikuChatOffsetX: 22, kikuNameplateWidth: 180 });
    expect(container.querySelectorAll('[data-kiku-nameplate-width="180"]')).toHaveLength(2);
    expect(container.querySelector('[data-kiku-layer="chat"] foreignObject')?.getAttribute('x')).toBe('292');
  });

  it.each([false, true])('preserves the remaining message deadline after moderation (already expired=%s)', async expired => {
    vi.useFakeTimers();
    const timedConfig = { ...config, animationOut: 'none' as const, hideAfter: 1, enableSpamCollapse: true };
    const older = message('older', { message: 'hello' });
    const newer = message('newer', { message: 'hello', username: 'bob' });
    const render = (messages: ChatMessage[]) => act(async () => {
      root.render(<ChatOverlay config={timedConfig} externalMessages={messages} />);
    });
    const advance = (ms: number) => act(async () => { vi.advanceTimersByTime(ms); });
    await render([older]);
    await advance(500);
    await render([older, newer]);
    await advance(expired ? 1000 : 250);
    expect(Boolean(container.querySelector('[data-chat-message-id="newer"]'))).toBe(!expired);
    await render([older]);
    if (!expired) {
      expect(container.querySelector('[data-chat-message-id="older"]')).not.toBeNull();
      await advance(250);
    }
    expect(container.querySelector('[data-chat-message-id="older"]')).toBeNull();
  });

  it('retains the latest repeat deadline when moderation removes the first repeat', async () => {
    vi.useFakeTimers();
    const timedConfig = { ...config, animationOut: 'none' as const, hideAfter: 1, enableSpamCollapse: true };
    const older = message('older', { message: 'hello' });
    const newer = message('newer', { message: 'hello', username: 'bob' });
    const render = (messages: ChatMessage[]) => act(async () => {
      root.render(<ChatOverlay config={timedConfig} externalMessages={messages} />);
    });
    const advance = (ms: number) => act(async () => { vi.advanceTimersByTime(ms); });
    await render([older]);
    await advance(500);
    await render([older, newer]);
    await advance(500);
    await render([newer]);
    expect(container.querySelector('[data-chat-message-id="newer"]')).not.toBeNull();
    await advance(500);
    expect(container.querySelector('[data-chat-message-id="newer"]')).toBeNull();
  });

  it('uses local delivery time and restores expired preview cards while auto-hide is disabled', async () => {
    vi.useFakeTimers();
    const timedConfig = { ...config, animationOut: 'none' as const, hideAfter: 1, enableSpamCollapse: true };
    const older = message('older', { message: 'hello', timestamp: Date.now() + 1_000_000 });
    const newer = message('newer', { message: 'hello', timestamp: 1, username: 'bob' });
    const render = (messages: ChatMessage[], hideAfter: number) => act(async () => {
      root.render(<ChatOverlay config={{ ...timedConfig, hideAfter }} externalMessages={messages} />);
    });
    const advance = (ms: number) => act(async () => { vi.advanceTimersByTime(ms); });
    const card = () => container.querySelector('[data-chat-message-id]');
    await render([older], 1);
    await advance(900);
    await render([older, newer], 1);
    await advance(500);
    expect(card()?.getAttribute('data-chat-message-id')).toBe('newer');
    await advance(500);
    expect(card()).toBeNull();
    await render([older], 0);
    await advance(2000);
    expect(card()?.getAttribute('data-chat-message-id')).toBe('older');
    await render([older], 1);
    await advance(999);
    expect(card()).not.toBeNull();
    await advance(1);
    expect(card()).toBeNull();
  });

  it('hides an expired card on resume before a suspended timeout runs', async () => {
    vi.useFakeTimers();
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    await act(async () => root.render(<ChatOverlay config={{ ...config, hideAfter: 1 }} externalMessages={[message('sleep')]} />));
    visibility.mockReturnValue('hidden');
    await act(async () => document.dispatchEvent(new Event('visibilitychange')));
    expect(container.querySelector('[data-chat-message-id="sleep"]')).not.toBeNull();
    vi.setSystemTime(Date.now() + 300_000);
    visibility.mockReturnValue('visible');
    await act(async () => document.dispatchEvent(new Event('visibilitychange')));
    expect(container.querySelector('[data-chat-message-id="sleep"]')).toBeNull();
  });

  it('keeps the scroll position when unrelated appearance settings change', async () => {
    const scrollConfig = { ...config, enableSpamCollapse: true, direction: 'bottom-to-top' as const };
    const messages = [message('older', { message: 'hello' }), message('newer', { message: 'hello' })];
    const render = (textColor: string) => act(async () => {
      root.render(<ChatOverlay config={{ ...scrollConfig, textColor }} externalMessages={messages} />);
    });
    await render('#000000');
    const list = container.querySelector('[data-chat-message-id]')?.parentElement;
    expect(list).toBeDefined();
    list!.scrollTop = 37;
    await render('#ffffff');
    expect(list!.scrollTop).toBe(37);
  });

  it.each([
    { direction: 'bottom-to-top' },
    { direction: 'top-to-bottom', layoutTemplate: 'kikuChat', kikuSceneMode: 'transparent' },
    { direction: 'top-to-bottom', layoutTemplate: 'kikuChat', kikuSceneMode: 'bubbles' },
    { direction: 'top-to-bottom', layoutTemplate: 'kikuChat', kikuSceneMode: 'room' },
  ] satisfies Partial<OverlayConfig>[])('defers scroll writes until a changed feed is visible (%j)', async patch => {
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    const scroll = vi.spyOn(Element.prototype, 'scrollTop', 'set');
    const scrollConfig = { ...config, ...patch };
    const entries = [message('one'), message('two'), message('three'), message('four')];
    const render = (count: number) => act(async () => {
      root.render(<ChatOverlay config={scrollConfig} externalMessages={entries.slice(0, count)} />);
    });
    const show = (state: DocumentVisibilityState) => act(async () => {
      visibility.mockReturnValue(state);
      document.dispatchEvent(new Event('visibilitychange'));
    });

    await render(1);
    expect(scroll.mock.calls).toEqual([[0]]);
    scroll.mockClear();
    await show('hidden');
    await show('visible');
    expect(scroll).not.toHaveBeenCalled();

    await show('hidden');
    await render(2);
    await render(3);
    expect(scroll).not.toHaveBeenCalled();
    await show('visible');
    expect(scroll.mock.calls).toEqual([[0]]);
    await render(4);
    expect(scroll.mock.calls).toEqual([[0], [0]]);
  });

  it('updates autoscroll for hidden direction changes and visible Kiku scene changes', async () => {
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    const scroll = vi.spyOn(Element.prototype, 'scrollTop', 'set');
    const entries = [message('one')];
    const render = (patch: Partial<OverlayConfig>) => act(async () => {
      root.render(<ChatOverlay config={{ ...config, ...patch }} externalMessages={entries} />);
    });
    const show = (state: DocumentVisibilityState) => act(async () => {
      visibility.mockReturnValue(state);
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await render({ direction: 'bottom-to-top' });
    expect(scroll.mock.calls).toEqual([[0]]);
    scroll.mockClear();

    await show('hidden');
    await render({ direction: 'top-to-bottom' });
    await render({ direction: 'bottom-to-top' });
    expect(scroll).not.toHaveBeenCalled();
    await show('visible');
    expect(scroll.mock.calls).toEqual([[0]]);

    await render({ layoutTemplate: 'kikuChat', kikuSceneMode: 'bubbles' });
    await render({ layoutTemplate: 'kikuChat', kikuSceneMode: 'room' });
    expect(scroll.mock.calls).toEqual([[0], [0], [0]]);

    await show('hidden');
    await render({ layoutTemplate: 'kikuChat', kikuSceneMode: 'transparent' });
    await render({ direction: 'top-to-bottom' });
    await show('visible');
    expect(scroll.mock.calls).toEqual([[0], [0], [0]]);
  });

  it('keeps a flow observer through a hidden arrival and expiry, registering only the new visible card', async () => {
    vi.useFakeTimers();
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    const observers: Array<{ observe: ReturnType<typeof vi.fn>; unobserve: ReturnType<typeof vi.fn> }> = [];
    vi.stubGlobal('ResizeObserver', class {
      observe = vi.fn();
      unobserve = vi.fn();
      constructor() { observers.push(this); }
      disconnect() {}
    });
    const animated = { ...config, hideAfter: 1, animationOut: 'fadeOut' as const, reducedMotion: false };
    const older = message('older');
    const newer = message('newer');
    const render = (messages: ChatMessage[]) => act(async () => {
      root.render(<ChatOverlay config={animated} externalMessages={messages} />);
    });
    const advance = (ms: number) => act(async () => { vi.advanceTimersByTime(ms); });
    const card = (id: string) => container.querySelector(`[data-chat-message-id="${id}"]`);
    await render([older]);
    const previousCard = card('older');
    expect(observers[0].observe.mock.calls).toEqual([[previousCard]]);
    visibility.mockReturnValue('hidden');
    await act(async () => document.dispatchEvent(new Event('visibilitychange')));
    const offsets = (['offsetTop', 'offsetLeft', 'offsetWidth', 'offsetHeight'] as const).map(offset =>
      vi.spyOn(HTMLElement.prototype, offset, 'get'));
    await advance(800);
    await render([older, newer]);
    await advance(200);
    expect(card('older')?.getAttribute('data-message-flow-state')).toBe('exiting');
    expect(observers[0].unobserve.mock.calls).toEqual([[previousCard]]);
    expect(observers[0].observe.mock.calls).toEqual([[previousCard]]);
    for (const offset of offsets) expect(offset).not.toHaveBeenCalled();
    await advance(animated.animationSpeed + 50);
    expect(card('older')).toBeNull();
    visibility.mockReturnValue('visible');
    await act(async () => document.dispatchEvent(new Event('visibilitychange')));
    expect(observers).toHaveLength(1);
    expect(observers[0].observe.mock.calls).toEqual([[previousCard], [card('newer')]]);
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
