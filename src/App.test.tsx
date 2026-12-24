// @vitest-environment jsdom
import { act, Profiler, StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TwitchSocket } from './utils/twitchChatClient';
import App from './App';

class BrowserSocket implements TwitchSocket {
  static instances: BrowserSocket[] = [];
  readyState = 0;
  onopen: TwitchSocket['onopen'] = null;
  onmessage: TwitchSocket['onmessage'] = null;
  onerror: TwitchSocket['onerror'] = null;
  onclose: TwitchSocket['onclose'] = null;
  sent: string[] = [];

  constructor(readonly url: string) { BrowserSocket.instances.push(this); }
  send(text: string) { this.sent.push(text); }
  close() {
    this.readyState = 3;
    this.onclose?.call(this as unknown as WebSocket, new Event('close') as CloseEvent);
  }
  open() {
    this.readyState = 1;
    this.onopen?.call(this as unknown as WebSocket, new Event('open'));
  }
  receive(data: string) {
    this.onmessage?.call(this as unknown as WebSocket, new MessageEvent('message', { data }));
  }
}

let container: HTMLDivElement;
let root: Root | null;
let originalUrl: string;

beforeEach(() => {
  originalUrl = window.location.href;
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('WebSocket', BrowserSocket);
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  BrowserSocket.instances = [];
  window.localStorage.clear();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await unmount();
  for (const link of googleFonts()) link.remove();
  container.remove();
  window.localStorage.clear();
  window.history.replaceState({}, '', originalUrl);
  vi.restoreAllMocks();
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function mount(url: string, strict = false) {
  window.history.replaceState({}, '', url);
  await act(async () => root!.render(strict ? <StrictMode><App /></StrictMode> : <App />));
}

async function unmount() {
  if (!root) return;
  await act(async () => root!.unmount());
  root = null;
}

async function click(text: string) {
  const button = [...container.querySelectorAll('button')].find(node => (node.getAttribute('aria-label') ?? node.textContent?.trim()) === text);
  if (!button) throw new Error(`Missing button ${text}`);
  await act(async () => button.click());
}

async function editChannel(text: string) {
  const input = container.querySelector<HTMLInputElement>('[aria-label="Twitch канал"]');
  if (!input) throw new Error('Missing channel input');
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

function messageIds() {
  return [...container.querySelectorAll<HTMLElement>('[data-chat-message-id]')].map(node => node.dataset.chatMessageId);
}

function message(id: string, text: string, login = 'alice') {
  return `@display-name=Alice;id=${id} :${login}!${login}@host PRIVMSG #mixed_channel :${text}`;
}

function googleFonts() {
  return [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')]
    .filter(link => new URL(link.href).hostname === 'fonts.googleapis.com');
}

describe('App browser entry points', () => {
  it.each([
    ['?m%6fde=overlay&mode=editor&channel=f%69rst&channel=second', 'overlay', 'first', 0],
    ['?mode=editor&mode=overlay&channel=f%69rst&channel=second', 'editor', 'first', 1],
    ['?unknown=1&%75nknown=2', 'editor', 'saved', 1],
  ] as const)('reads one query snapshot and checks the saved revision only in the editor: %s', async (query, mode, channel, storedReads) => {
    window.history.replaceState({}, '', '/nested/path' + query);
    localStorage.setItem('twitch-chat-overlay.config.v3', JSON.stringify({ theme: 'dark', channel: 'saved' }));
    const get = vi.spyOn(Storage.prototype, 'getItem');
    const Original = URLSearchParams;
    let reads = 0;
    vi.stubGlobal('URLSearchParams', class extends Original {
      constructor(init?: ConstructorParameters<typeof Original>[0]) {
        super(init);
        if (init === query) reads++;
      }
    });
    const commits: string[] = [];
    await act(async () => root!.render(<Profiler id="entry" onRender={() => commits.push(container.textContent ?? '')}><App /></Profiler>));
    expect(reads).toBe(1);
    expect(get.mock.calls.filter(([key]) => key === 'twitch-chat-overlay.config.v3')).toHaveLength(storedReads);
    expect(commits.length).toBeGreaterThan(0);
    expect(commits.some(text => text.includes('Загрузка оверлея'))).toBe(false);
    if (mode === 'overlay') {
      expect(BrowserSocket.instances).toHaveLength(1);
      await act(async () => BrowserSocket.instances[0].open());
      expect(BrowserSocket.instances[0].sent).toContain('JOIN #' + channel);
    } else {
      const field = container.querySelector<HTMLInputElement>('[aria-label="URL для OBS Browser Source"]')!;
      expect(new Original(new URL(field.value).search).get('channel')).toBe(channel);
      expect(BrowserSocket.instances).toHaveLength(0);
    }
  });

  it.each(['Comfortaa', 'Georgia'])('opens the overlay with %s without requesting remote fonts', async font => {
    await mount(`/overlay?mode=overlay&channel=mixed_channel&fontFamily=${font}`);
    expect(BrowserSocket.instances).toHaveLength(1);
    expect(googleFonts()).toEqual([]);
  });

  it('requests the selected family once while chat works without the response', async () => {
    await mount('/overlay?mode=overlay&channel=mixed_channel&fontFamily=Roboto&fontWeight=400&usernameFontWeight=600&hideAfter=0&animationIn=none', true);
    expect(googleFonts().map(link => new URL(link.href).searchParams.get('family'))).toEqual(['Roboto:wght@300;400;500;700']);
    const socket = BrowserSocket.instances.find(candidate => candidate.readyState !== 3)!;
    await act(async () => {
      socket.open();
      socket.receive(message('fallback', 'Visible with a fallback'));
    });
    expect(messageIds()).toEqual(['fallback']);
    expect(googleFonts()).toHaveLength(1);
  });

  it('uses system fonts for the editor without an unrelated remote font request', async () => {
    await mount('/editor?fontFamily=Georgia');
    expect(googleFonts()).toEqual([]);
  });

  it('keeps quoted family stacks and retries a failed stylesheet on reconnecting to the network', async () => {
    await mount('/overlay?mode=overlay&fontFamily=%22Custom%2C+Inter%22%2C+%22open++sans%22%2C+serif');
    const [link] = googleFonts();
    expect(googleFonts().map(link => new URL(link.href).searchParams.get('family'))).toEqual(['Open Sans:wght@300;400;500;600;700']);
    link.dispatchEvent(new Event('error'));
    expect(googleFonts()).toEqual([]);
    window.dispatchEvent(new Event('online'));
    expect(googleFonts().map(link => link.href)).toEqual([link.href]);
    window.dispatchEvent(new Event('online'));
    expect(googleFonts()).toHaveLength(1);
  });

  it.each([
    [String.raw`Open\ Sans, serif`, 'Open Sans'],
    [String.raw`\49 nter, serif`, 'Inter'],
  ])('resolves escaped CSS font-family %s', async (fontFamily, expected) => {
    const search = new URLSearchParams({ mode: 'overlay', fontFamily });
    await mount(`/overlay?${search}`);
    expect(googleFonts().map(link => link.dataset.chatFont)).toEqual([expected]);
  });

  it.each(['/editor', '/editor?mode=unknown', '/editor?mode=Overlay'])('opens the usable editor for %s without a live chat connection', async url => {
    await mount(url);
    expect(container.querySelector('h1')?.textContent).toBe('Студия чата');
    expect(container.querySelector('[aria-label="Twitch канал"]')).not.toBeNull();
    const obsUrl = container.querySelector<HTMLInputElement>('[aria-label="URL для OBS Browser Source"]');
    expect(obsUrl).not.toBeNull();
    expect(obsUrl!.readOnly).toBe(true);
    expect(BrowserSocket.instances).toHaveLength(0);
    expect(messageIds().length).toBeGreaterThan(0);
  });

  it('uses normalized URL settings in the live overlay connection and rendered messages', async () => {
    await mount('/overlay?mode=overlay&channel=%20%23MiXeD_Channel%20&maxMessages=2&hideBots=1&hideCommands=true&fontSize=999&layoutTemplate=smsBubble&hideAfter=0&animationIn=none&reducedMotion=true&enableSpamCollapse=false');
    expect(container.querySelector('h1')).toBeNull();
    expect(container.querySelector('button')).toBeNull();
    expect(container.textContent).not.toContain('Загрузка оверлея');
    expect(BrowserSocket.instances).toHaveLength(1);
    const socket = BrowserSocket.instances[0];
    expect(socket.url).toBe('wss://irc-ws.chat.twitch.tv:443');
    await act(async () => {
      socket.open();
      socket.receive(':tmi.twitch.tv ROOMSTATE #mixed_channel');
      socket.receive([
        message('old', 'Old message'),
        message('visible', 'Visible message'),
        message('bot', 'Hidden bot', 'nightbot'),
        message('command', '!hidden-command'),
        message('latest', 'Latest message'),
      ].join('\r\n'));
    });
    expect(socket.sent).toContain('JOIN #mixed_channel');
    expect(messageIds()).toEqual(['latest', 'visible']);
    expect(container.textContent).toContain('Latest message');
    expect(container.textContent).not.toContain('Hidden bot');
    const body = [...container.querySelectorAll<HTMLElement>('span')].find(node => node.textContent === 'Latest message');
    expect(body?.style.fontSize).toBe('256px');
  });

  it('renders an empty overlay without connecting when the URL has no channel', async () => {
    await mount('/overlay?mode=overlay');
    expect(container.querySelector('button')).toBeNull();
    expect(container.textContent).toBe('');
    expect(BrowserSocket.instances).toHaveLength(0);
  });

  it('imports an editor link once, keeping unrelated search fields and the hash on refresh', async () => {
    await mount('/editor?tracking=123&theme=kiku&kikuSceneMode=room&channel=violet#keep', true);
    await act(async () => vi.advanceTimersByTime(301));
    expect(window.location.search).toBe('?tracking=123');
    expect(window.location.hash).toBe('#keep');
    await click('Котики');
    await editChannel('new_channel');
    await act(async () => window.dispatchEvent(new Event('pagehide')));
    await unmount();
    root = createRoot(container);
    await mount(window.location.href);
    const input = container.querySelector<HTMLInputElement>('[aria-label="URL для OBS Browser Source"]')!;
    expect(new URL(input.value).searchParams.get('layoutTemplate')).toBe('catBubble');
    expect(new URL(input.value).searchParams.get('channel')).toBe('new_channel');
    await click('Kiku');
    expect(new URL(input.value).searchParams.get('kikuSceneMode')).toBe('room');
  });

  it('retains the original URL as a recovery path when startup save fails', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
    await mount('/editor?channel=violet&catSize=90');
    await act(async () => vi.advanceTimersByTime(301));
    expect(window.location.search).toBe('?channel=violet&catSize=90');
  });

  it.each(['theme=kiku&layoutTemplate=catBubble', 'theme=custom&layoutTemplate=kikuChat', 'layoutTemplate=typo'])(
    'preserves both profiles on opening an inconsistent editor link (%s)', async selectors => {
      const key = 'twitch-chat-overlay.config.v4';
      localStorage.setItem(key, JSON.stringify({
        config: { theme: 'kiku', hideAfter: 41, channel: 'stay' }, other: { layoutTemplate: 'catBubble', catSize: 113 },
      }));
      await mount('/editor?' + selectors + '&channel=wrong&hideAfter=2&tracking=ok#keep');
      await act(async () => vi.advanceTimersByTime(301));
      expect(JSON.parse(localStorage.getItem(key)!)).toMatchObject({
        config: { theme: 'kiku', hideAfter: 41, channel: 'stay' }, other: { layoutTemplate: 'catBubble', catSize: 113 },
      });
      expect(container.textContent).toContain('Настройки из ссылки не применены');
      await click('Убрать параметры');
      expect(window.location.search).toBe('?tracking=ok');
      expect(window.location.hash).toBe('#keep');
    },
  );

  it('extracts the Twitch channel from a retired editor link without installing the old look', async () => {
    await mount('/editor?channel=legacy&theme=dark&fontSize=52');
    const input = container.querySelector<HTMLInputElement>('[aria-label="URL для OBS Browser Source"]')!;
    const params = new URL(input.value).searchParams;
    expect(params.get('layoutTemplate')).toBe('catBubble');
    expect(params.get('fontSize')).toBe('17');
    expect(params.get('channel')).toBe('legacy');
  });

  it('opens a new overlay tab with the latest editor config and current base URL', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    await mount('/editor?channel=original&fontSize=22&layoutTemplate=catBubble&tracking=discard#preview');
    await click('Открыть оверлей');
    expect(open).toHaveBeenCalledTimes(1);
    expect(new URL(String(open.mock.calls[0][0])).searchParams.get('channel')).toBe('original');

    await editChannel('Latest_Channel!');
    window.history.replaceState({}, '', '/nested/editor?old=discard#obsolete');
    await click('Открыть оверлей');
    expect(open).toHaveBeenCalledTimes(2);
    const [href, target] = open.mock.calls[1];
    const url = new URL(String(href));
    expect(target).toBe('_blank');
    expect(url.origin).toBe(window.location.origin);
    expect(url.pathname).toBe('/nested/editor');
    expect(url.hash).toBe('');
    expect(url.searchParams.get('mode')).toBe('overlay');
    expect(url.searchParams.get('channel')).toBe('latest_channel');
    expect(url.searchParams.get('fontSize')).toBe('22');
    expect(url.searchParams.get('theme')).toBe('custom');
    expect(url.searchParams.get('layoutTemplate')).toBe('catBubble');
    expect(url.searchParams.has('old')).toBe(false);
    expect(url.searchParams.has('tracking')).toBe(false);
    expect(container.querySelector('h1')).not.toBeNull();
    expect(BrowserSocket.instances).toHaveLength(0);
  });

  it('disposes the real overlay session and pending retry on StrictMode unmount', async () => {
    await mount('/overlay?mode=overlay&channel=mixed_channel&hideAfter=0&animationIn=none', true);
    const live = BrowserSocket.instances.filter(socket => socket.readyState !== 3);
    expect(live).toHaveLength(1);
    const socket = live[0];
    await act(async () => {
      socket.open();
      socket.receive(':tmi.twitch.tv ROOMSTATE #mixed_channel');
      socket.receive(message('live', 'Before unmount'));
    });
    expect(messageIds()).toEqual(['live']);
    await act(async () => socket.close());
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    const connectionCount = BrowserSocket.instances.length;
    await unmount();
    expect(BrowserSocket.instances.every(item => item.readyState === 3)).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
    await act(async () => vi.advanceTimersByTime(60000));
    expect(BrowserSocket.instances).toHaveLength(connectionCount);
    expect(container.textContent).toBe('');
  });
});
