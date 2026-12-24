// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TwitchSocket } from '../utils/twitchChatClient';
import { ConfiguratorV2 } from './ConfiguratorV2';

class PreviewSocket implements TwitchSocket {
  static instances: PreviewSocket[] = [];
  readyState = 0;
  onopen: TwitchSocket['onopen'] = null;
  onmessage: TwitchSocket['onmessage'] = null;
  onerror: TwitchSocket['onerror'] = null;
  onclose: TwitchSocket['onclose'] = null;
  sent: string[] = [];
  constructor() { PreviewSocket.instances.push(this); }
  send(text: string) { this.sent.push(text); }
  close() { this.readyState = 3; this.onclose?.call(this as unknown as WebSocket, new Event('close') as CloseEvent); }
  open() { this.readyState = 1; this.onopen?.call(this as unknown as WebSocket, new Event('open')); }
  receive(data: string) { this.onmessage?.call(this as unknown as WebSocket, new MessageEvent('message', { data })); }
}

let root: Root;
let container: HTMLDivElement;
let resize: ResizeObserverCallback;
const dialogDescriptors = Object.getOwnPropertyDescriptors(HTMLDialogElement.prototype);

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('WebSocket', PreviewSocket);
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => window.setTimeout(() => callback(16), 16));
  vi.stubGlobal('cancelAnimationFrame', (id: number) => window.clearTimeout(id));
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: ResizeObserverCallback) { resize = callback; }
    observe() {} disconnect() {}
  });
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true; } },
    close: { configurable: true, value(this: HTMLDialogElement) { this.open = false; } },
  });
  PreviewSocket.instances = [];
  window.localStorage.clear();
  window.history.replaceState({}, '', '/editor?channel=test&hideAfter=0&animationIn=none&enableParticles=false&enableSpamCollapse=false&collapseSameUser=false&priorityMode=false&previewCanvasWidth=400&previewCanvasHeight=600');
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  window.localStorage.clear();
  for (const name of ['showModal', 'close']) {
    if (dialogDescriptors[name]) Object.defineProperty(HTMLDialogElement.prototype, name, dialogDescriptors[name]);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, name);
  }
  vi.restoreAllMocks();
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function mount() {
  await act(async () => root.render(<ConfiguratorV2 onLaunchOverlay={() => {}} />));
}
function button(label: string, scope: ParentNode = container): HTMLButtonElement {
  const found = [...scope.querySelectorAll<HTMLButtonElement>('button')].find(element =>
    element.textContent?.replace(/[▲▼]/g, '').trim() === label || element.getAttribute('aria-label') === label);
  if (!found) throw new Error(`Missing button: ${label}`);
  return found;
}
async function click(label: string, scope?: ParentNode) { await act(async () => button(label, scope).click()); }
function cards() { return [...container.querySelectorAll<HTMLElement>('[data-chat-message-id]')]; }
function obs() { return new URL(container.querySelector<HTMLInputElement>('[aria-label="URL для OBS Browser Source"]')!.value); }
async function edit(input: HTMLInputElement, text: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
function channel() { return container.querySelector<HTMLInputElement>('[aria-label="Twitch канал"]')!; }
async function submit(text: string, keyboard = true) {
  const input = container.querySelector<HTMLInputElement>('[aria-label="Тестовое сообщение"]')!;
  await edit(input, text);
  if (keyboard) await act(async () => input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })));
  else await click('Отправить');
}
async function inject(label: string) {
  await click('Тестовые события');
  await click(label);
}
async function pauseAndClear() { await click('Пауза'); await click('Очистить'); }

describe('general editor start and demo workflows', () => {
  it('keeps a paused cat preview available to edit without disabling live expiry', async () => {
    window.history.replaceState({}, '', '/editor?channel=test&hideAfter=2&reducedMotion=true');
    await mount();
    await click('Котики');
    await click('Пауза');
    await act(async () => vi.advanceTimersByTime(5000));
    expect(cards()).toHaveLength(4);
    for (const card of cards()) {
      expect(card.querySelectorAll('.cat-head')).toHaveLength(1);
      expect(card.querySelector('.cat-name')?.textContent).toBeTruthy();
      expect(card.querySelector('.cat-speech')?.textContent).toBeTruthy();
    }
    expect(obs().searchParams.get('hideAfter')).toBe('2');
    expect(PreviewSocket.instances).toHaveLength(0);
    await click('Живой');
    expect(PreviewSocket.instances).toHaveLength(1);
    const socket = PreviewSocket.instances[0];
    await act(async () => {
      socket.open();
      socket.receive('@id=a;display-name=Alice :alice!a@host PRIVMSG #test :мяу\r\n@id=b;display-name=Alice :alice!a@host PRIVMSG #test :мяу\r\n');
    });
    expect(cards()).toHaveLength(2);
    expect(container.querySelectorAll('.cat-head')).toHaveLength(2);
    await act(async () => vi.advanceTimersByTime(2100));
    expect(cards()).toHaveLength(0);
    await click('Демо');
    expect(cards()).toHaveLength(4);
  });

  it('keeps expired cards hidden when reselecting the active design and restarts the demo on reset', async () => {
    window.history.replaceState({}, '', '/editor?channel=test&hideAfter=1&reducedMotion=true');
    await mount();
    await click('Котики');
    await act(async () => vi.advanceTimersByTime(1100));
    expect(cards()).toHaveLength(0);
    await click('Котики');
    expect(cards()).toHaveLength(0);
    await click('Ещё');
    await click('Сбросить оформление');
    await click('Сбросить «Котики»');
    expect(cards()).toHaveLength(4);
    expect(obs().searchParams.get('channel')).toBe('test');
  });

  it('keeps custom messages, pause and clear actions local to each design', async () => {
    await mount();
    await pauseAndClear();
    await submit('Проверка своей реплики');
    await click('Kiku');
    await pauseAndClear();
    await submit('Только Kiku');
    expect(cards()).toHaveLength(1);
    expect(cards()[0].textContent).toContain('Только Kiku');
    await click('Котики');
    expect(button('Старт').disabled).toBe(false);
    await click('Котики');
    expect(cards()).toHaveLength(1);
    expect(cards()[0].querySelector('.cat-speech')?.textContent).toBe('Проверка своей реплики');
  });

  it.each([false, true])('keeps the cat spacing within reach of its slider after switching away (%s)', async change => {
    await mount();
    await click('Котики');
    if (change) {
      await click('Kiku');
      await click('Котики');
    }
    await click('Чат');
    const gap = [...container.querySelectorAll<HTMLInputElement>('input[type="range"]')].find(input =>
      document.getElementById(input.getAttribute('aria-labelledby')!)?.textContent === 'Расстояние');
    expect(gap?.value).toBe(obs().searchParams.get('messageGap'));
  });

  it('connects to the selected channel immediately but waits for live channel edits to settle', async () => {
    await mount();
    await click('Живой');
    expect(PreviewSocket.instances).toHaveLength(1);
    const first = PreviewSocket.instances[0];
    await act(async () => {
      first.open();
      first.receive(':tmi.twitch.tv ROOMSTATE #test\r\n');
      first.receive('@id=live;display-name=Viewer :viewer!v@host PRIVMSG #test :Previous channel\r\n');
    });
    expect(cards()[0]?.textContent).toContain('Previous channel');

    await edit(channel(), 'NE!');
    expect(obs().searchParams.get('channel')).toBe('ne');
    expect(cards()).toHaveLength(0);
    expect(first.readyState).toBe(3);
    await act(async () => vi.advanceTimersByTime(200));
    await edit(channel(), 'NEw!');
    await act(async () => vi.advanceTimersByTime(299));
    expect(PreviewSocket.instances).toHaveLength(1);
    await act(async () => vi.advanceTimersByTime(1));
    expect(PreviewSocket.instances).toHaveLength(2);
    await act(async () => PreviewSocket.instances[1].open());
    expect(PreviewSocket.instances[1].sent.join('\n')).toContain('JOIN #new');

    await edit(channel(), 'pending');
    await click('Демо');
    await act(async () => vi.advanceTimersByTime(300));
    expect(PreviewSocket.instances).toHaveLength(2);
    await click('Живой');
    expect(PreviewSocket.instances).toHaveLength(3);
    await edit(channel(), '');
    await act(async () => vi.advanceTimersByTime(300));
    expect(PreviewSocket.instances).toHaveLength(3);
    expect(PreviewSocket.instances[2].readyState).toBe(3);
  });

  it.each([null, JSON.stringify({ config: { theme: 'custom', channel: 'existing' }, other: { theme: 'kiku' } })])(
    'does not overwrite another tab before the initial autosave when starting with %s', async initial => {
      window.history.replaceState({}, '', '/editor');
      const key = 'twitch-chat-overlay.config.v4';
      if (initial !== null) window.localStorage.setItem(key, initial);
      await mount();
      const newer = JSON.stringify({ config: { theme: 'custom', channel: 'newer_tab' }, other: { theme: 'kiku' } });
      window.localStorage.setItem(key, newer);
      await act(async () => window.dispatchEvent(new Event('pagehide')));
      await act(async () => vi.advanceTimersByTime(300));
      expect(window.localStorage.getItem(key)).toBe(newer);

      await edit(channel(), 'explicit_edit');
      await act(async () => vi.advanceTimersByTime(300));
      expect(window.localStorage.getItem(key)).toBe(newer);
      expect(channel().value).toBe('explicit_edit');
      expect(container.textContent).toContain('Ваш черновик не сохранён');
      const newest = JSON.stringify({ config: { theme: 'custom', channel: 'another_save' }, other: { theme: 'kiku' } });
      window.localStorage.setItem(key, newest);
      await click('Заменить сохранённые настройки');
      expect(window.localStorage.getItem(key)).toBe(newest);
      expect(container.textContent).toContain('снова изменились');
      await click('Заменить сохранённые настройки');
      expect(JSON.parse(window.localStorage.getItem(key)!).config.channel).toBe('explicit_edit');
      expect(container.textContent).not.toContain('Ваш черновик не сохранён');
      await edit(channel(), 'next_edit');
      await act(async () => vi.advanceTimersByTime(300));
      expect(JSON.parse(window.localStorage.getItem(key)!).config.channel).toBe('next_edit');
    },
  );
  it('normalizes a channel to Twitch length while keeping the visible field and OBS URL consistent', async () => {
    await mount();
    await edit(channel(), '#ABCDEFGHIJKLMNOPQRSTUVWXYZ12345!');
    expect(channel().value).toBe('abcdefghijklmnopqrstuvwxy');
    expect(obs().searchParams.get('channel')).toBe('abcdefghijklmnopqrstuvwxy');
  });

  it('does not resave a normalized channel when the setting is unchanged', async () => {
    const writes = vi.spyOn(Storage.prototype, 'setItem');
    await mount();
    await act(async () => vi.advanceTimersByTime(300));
    expect(writes).toHaveBeenCalledTimes(1);

    await edit(channel(), 'TEST!');
    expect(channel().value).toBe('test');
    expect(obs().searchParams.get('channel')).toBe('test');
    await act(async () => vi.advanceTimersByTime(300));
    expect(writes).toHaveBeenCalledTimes(1);
  });

  it('keeps an edited mention login within the same limit used by import and reload', async () => {
    await mount();
    await click('Чат');
    const toggle = container.querySelector<HTMLButtonElement>('[aria-label="Подсвечивать упоминания"]')!;
    if (toggle.getAttribute('aria-checked') === 'false') await act(async () => toggle.click());
    const mention = container.querySelector<HTMLInputElement>('[placeholder="имя канала"]')!;
    await edit(mention, '@ABCDEFGHIJKLMNOPQRSTUVWXYZ12345!');
    expect(mention.value).toBe('abcdefghijklmnopqrstuvwxy');
    expect(obs().searchParams.get('streamerName')).toBe('abcdefghijklmnopqrstuvwxy');
  });

  it('exports exactly the two available designs with their own layout and the shared channel', async () => {
    await mount();
    const choices = container.querySelector('[aria-label="Оформление чата"]')!;
    expect([...choices.querySelectorAll('button')].map(b => b.textContent)).toEqual(['Котики', 'Kiku']);
    for (const [label, theme, layout] of [['Kiku', 'kiku', 'kikuChat'], ['Котики', 'custom', 'catBubble']]) {
      await click(label, choices);
      const params = obs().searchParams;
      expect(params.get('theme')).toBe(theme);
      expect(params.get('layoutTemplate')).toBe(layout);
      expect(params.get('layoutStyle')).toBe('vertical');
      expect(params.get('channel')).toBe('test');
      expect(button(label, choices).getAttribute('aria-pressed')).toBe('true');
      expect(choices.querySelectorAll('[aria-pressed="true"]')).toHaveLength(1);
    }
  });

  it('restores open sections, scroll position and the unsent draft independently for each design', async () => {
    await mount();
    const panel = () => container.querySelector<HTMLElement>('.inspector-body')!;
    const draft = () => container.querySelector<HTMLInputElement>('[aria-label="Тестовое сообщение"]')!;
    await click('Чат');
    await click('События');
    await edit(draft(), 'Кошачий текст');
    await act(async () => {
      panel().scrollTop = 375;
      panel().dispatchEvent(new Event('scroll'));
    });
    await click('Kiku');
    await click('Чат');
    expect(panel().scrollTop).toBe(0);
    expect(draft().value).toBe('');
    await edit(draft(), 'Для Kiku');
    await click('Котики');
    expect(button('События').getAttribute('aria-expanded')).toBe('true');
    expect(panel().scrollTop).toBe(375);
    expect(draft().value).toBe('Кошачий текст');
    await click('Текст');
    expect(panel().scrollTop).toBe(0);
    await click('Чат');
    expect(panel().scrollTop).toBe(375);
    await click('Kiku');
    expect(draft().value).toBe('Для Kiku');
  });

  it('restores each inspector page, zoom and background independently after switching designs', async () => {
    await mount();
    await click('Текст');
    await click('Хромакей');
    await click('Увеличить предпросмотр');
    await click('Kiku');
    await click('Только облачка');
    await click('Эффекты');
    await click('Прозрачность');
    await click('Уменьшить предпросмотр');
    await edit(channel(), 'edited_channel');
    await click('Котики');
    expect(button('Текст').getAttribute('aria-pressed')).toBe('true');
    expect(button('Хромакей').getAttribute('aria-pressed')).toBe('true');
    expect(button('Вписать предпросмотр').textContent).toBe('125%');
    expect(channel().value).toBe('edited_channel');
    await click('Kiku');
    expect(button('Эффекты').getAttribute('aria-pressed')).toBe('true');
    expect(button('Прозрачность').getAttribute('aria-pressed')).toBe('true');
    expect(button('Вписать предпросмотр').textContent).toBe('75%');
    expect(obs().searchParams.get('kikuSceneMode')).toBe('bubbles');
  });

  it('trims a manually submitted message, renders Unicode emotes and ignores an empty submission', async () => {
    await mount();
    await pauseAndClear();
    await submit('  🙂 Kappa hello  ');
    expect(cards()).toHaveLength(1);
    expect(cards()[0].textContent).toContain('🙂');
    expect(cards()[0].textContent).toContain('hello');
    expect(cards()[0].querySelector('img[alt="Kappa"]')).not.toBeNull();
    expect(container.querySelector<HTMLInputElement>('[aria-label="Тестовое сообщение"]')!.value).toBe('');
    await submit('   ');
    expect(cards()).toHaveLength(1);
    expect(button('Отправить').disabled).toBe(true);
  });

  it('keeps the spam sample free of randomly assigned privileges', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.21);
    await mount();
    await pauseAndClear();
    await inject('Спам');
    expect(cards()[0].textContent).toContain('SpamBot');
    expect(cards()[0].querySelector('img[alt="moderator"]')).toBeNull();
  });

  it.each(['typed', 'injected'])('gives distinct identities to %s messages when the browser clock returns the same millisecond', async kind => {
    await mount();
    await pauseAndClear();
    if (kind === 'typed') { await submit('first', false); await submit('second', false); }
    else { await inject('Модератор'); await inject('Спам'); }
    expect(cards()).toHaveLength(2);
    expect(new Set(cards().map(card => card.dataset.chatMessageId)).size).toBe(2);
    if (kind === 'typed') {
      expect(cards()[0].textContent).toContain('second');
      expect(cards()[1].textContent).toContain('first');
    }
  });

  it.each([
    ['Подписка', 'sub'], ['Продление подписки', 'resub'], ['Подарок', 'giftsub'],
    ['10 подарков', 'massgift'], ['Bits', 'bits'], ['Рейд', 'raid'],
  ])('injects the %s event as the requested card type', async (label, event) => {
    await mount();
    await pauseAndClear();
    await inject(label);
    expect(cards()).toHaveLength(1);
    expect(cards()[0].querySelector('[data-message-event-label]')?.getAttribute('data-message-event-label')).toBe(event);
  });

  it.each([['Котики', 5500], ['Kiku', 1500]] as const)('pauses %s scheduling while hidden and resumes from a fresh interval', async (design, delay) => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    if (design === 'Kiku') window.history.replaceState({}, '', '/editor?theme=kiku&hideAfter=0&enableSpamCollapse=false');
    await mount();
    expect(button(design).getAttribute('aria-pressed')).toBe('true');
    await click('Очистить');
    await act(async () => vi.advanceTimersByTime(delay - 1));
    expect(cards()).toHaveLength(0);
    await act(async () => vi.advanceTimersByTime(1));
    expect(cards()).toHaveLength(1);
    visibility.mockReturnValue('hidden');
    await act(async () => document.dispatchEvent(new Event('visibilitychange')));
    await act(async () => vi.advanceTimersByTime(10_000));
    expect(cards()).toHaveLength(1);
    visibility.mockReturnValue('visible');
    await act(async () => document.dispatchEvent(new Event('visibilitychange')));
    await act(async () => vi.advanceTimersByTime(delay));
    expect(cards()).toHaveLength(2);
    await click('Пауза');
    await act(async () => vi.advanceTimersByTime(10_000));
    expect(cards()).toHaveLength(2);
  });
});

describe('general preview and application boundaries', () => {
  it('retains the live history needed by the other design across smaller limits, filters and moderation', async () => {
    window.history.replaceState({}, '', '/editor');
    localStorage.setItem('twitch-chat-overlay.config.v4', JSON.stringify({
      config: { theme: 'kiku', channel: 'test', maxMessages: 8, hideCommands: false, hideBots: false, hideAfter: 0, enableSpamCollapse: false, collapseSameUser: false },
      other: { layoutTemplate: 'catBubble', maxMessages: 3, hideCommands: true, hideBots: true, hideAfter: 0 },
    }));
    await mount();
    await click('Живой');
    const socket = PreviewSocket.instances[0];
    const ids = () => cards().map(n => n.dataset.chatMessageId);
    const line = (i: number, sender = 'v' + i, body = 'text ' + i) =>
      `@id=m${i};display-name=${sender} :${sender}!a@host PRIVMSG #test :${body}\r\n`;
    await act(async () => {
      socket.open();
      socket.receive([1, 2, 3, 4, 5, 6].map(i => line(i)).join(''));
    });
    expect(ids()).toEqual(['m6', 'm5', 'm4', 'm3', 'm2', 'm1']);
    await click('Котики');
    expect(ids()).toEqual(['m6', 'm5', 'm4']);
    await act(async () => socket.receive(line(7, 'nightbot') + line(8, 'tester', '!help')));
    expect(ids()).toEqual(['m6', 'm5', 'm4']);
    await click('Kiku');
    expect(ids()).toEqual(['m8', 'm7', 'm6', 'm5', 'm4', 'm3', 'm2', 'm1']);
    await click('Котики');
    await act(async () => socket.receive('@target-msg-id=m3 :tmi.twitch.tv CLEARMSG #test :text 3\r\n'));
    await click('Kiku');
    expect(ids()).toEqual(['m8', 'm7', 'm6', 'm5', 'm4', 'm2', 'm1']);
    await act(async () => socket.receive('@target-msg-id=m6 :tmi.twitch.tv CLEARMSG #test :text 6\r\n'));
    await click('Котики');
    expect(ids()).toEqual(['m5', 'm4']);
    await act(async () => socket.receive(Array.from({ length: 201 }, (_, i) => line(100 + i, 'viewer', '!ping')).join('')));
    expect(ids()).toEqual(['m5', 'm4']);
    await click('Kiku');
    expect(ids()).toEqual(['m300', 'm299', 'm298', 'm297', 'm296', 'm295', 'm294', 'm293']);
    expect(PreviewSocket.instances).toHaveLength(1);
    await act(async () => socket.receive(':tmi.twitch.tv CLEARCHAT #test\r\n'));
    await click('Котики');
    expect(ids()).toEqual([]);
  });

  it('does not restart a live message lifetime by switching designs', async () => {
    window.history.replaceState({}, '', '/editor?channel=test&hideAfter=2&reducedMotion=true');
    await mount();
    await click('Живой');
    const socket = PreviewSocket.instances[0];
    await act(async () => {
      socket.open();
      socket.receive('@id=age;tmi-sent-ts=1700000000000 :eve!a@host PRIVMSG #test :Two seconds\r\n');
    });
    expect(cards()).toHaveLength(1);
    await act(async () => vi.advanceTimersByTime(1400));
    await click('Kiku');
    await act(async () => vi.advanceTimersByTime(700));
    expect(cards()).toHaveLength(1);
    await click('Котики');
    expect(cards()).toHaveLength(0);
    await click('Kiku');
    expect(cards()).toHaveLength(1);
  });

  it('switches between live and demo sources with one connection and preserves the demo history', async () => {
    await mount();
    await pauseAndClear();
    await submit('saved demo');
    await click('Живой');
    expect(cards()).toHaveLength(0);
    expect(container.querySelector('[aria-label="Тестовое сообщение"]')).toBeNull();
    expect(PreviewSocket.instances).toHaveLength(1);
    const socket = PreviewSocket.instances[0];
    await act(async () => {
      socket.open();
      socket.receive(':tmi.twitch.tv ROOMSTATE #test');
      socket.receive('@id=live;display-name=Viewer :viewer!v@host PRIVMSG #test :Live only');
    });
    expect(socket.sent).toContain('JOIN #test');
    expect(cards()[0].textContent).toContain('Live only');
    await click('Kiku');
    expect(cards()[0].textContent).toContain('Live only');
    expect(PreviewSocket.instances).toHaveLength(1);
    expect(socket.readyState).toBe(1);
    await click('Котики');
    await click('Демо');
    expect(socket.readyState).toBe(3);
    expect(cards()).toHaveLength(1);
    expect(cards()[0].textContent).toContain('saved demo');
    await act(async () => vi.advanceTimersByTime(10_000));
    expect(PreviewSocket.instances).toHaveLength(1);
    expect(cards()).toHaveLength(1);
  });

  it('fits the preview to measured bounds and limits zoom without changing the exported canvas', async () => {
    await mount();
    const original = obs().href;
    const scale = () => container.querySelector<HTMLElement>('.configurator-preview [style*="transform: scale"]')!.style.transform;
    await act(async () => resize([{ contentRect: { width: 200, height: 300 } }] as ResizeObserverEntry[], {} as ResizeObserver));
    expect(scale()).toBe('scale(0.5)');
    await click('Увеличить предпросмотр');
    expect(scale()).toBe('scale(0.625)');
    for (let i = 0; i < 7; i++) await click('Увеличить предпросмотр');
    expect(button('Вписать предпросмотр').textContent).toBe('200%');
    expect(scale()).toBe('scale(1)');
    for (let i = 0; i < 7; i++) await click('Уменьшить предпросмотр');
    expect(button('Вписать предпросмотр').textContent).toBe('75%');
    expect(scale()).toBe('scale(0.375)');
    await click('Вписать предпросмотр');
    expect(scale()).toBe('scale(0.5)');
    expect(obs().href).toBe(original);
  });

  it('changes preview backgrounds and keeps OBS output settings stable', async () => {
    await mount();
    const original = obs().href;
    await click('Хромакей');
    expect(button('Хромакей').getAttribute('aria-pressed')).toBe('true');
    expect(container.querySelector('.configurator-preview [data-backdrop="chroma"]')).not.toBeNull();
    await click('Прозрачность');
    expect(button('Хромакей').getAttribute('aria-pressed')).toBe('false');
    expect(button('Прозрачность').getAttribute('aria-pressed')).toBe('true');
    expect(obs().href).toBe(original);
  });

  it.each([['Ещё', 'Импорт JSON'], ['Тестовые события', 'Модератор']])(
    'closes the %s menu on Escape and outside focus without executing an action', async (label, action) => {
      await mount();
      const before = cards().map(row => row.dataset.chatMessageId);
      await click(label);
      const trigger = button(label);
      expect(trigger.getAttribute('aria-expanded')).toBe('true');
      await act(async () => {
        const item = button(action);
        item.focus();
        item.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      });
      expect(document.activeElement).toBe(trigger);
      expect(trigger.getAttribute('aria-expanded')).toBe('false');
      await click(label);
      await act(async () => channel().focus());
      expect(document.activeElement).toBe(channel());
      expect(trigger.getAttribute('aria-expanded')).toBe('false');
      expect(cards().map(row => row.dataset.chatMessageId)).toEqual(before);
      expect(container.querySelector('dialog')).toBeNull();
    },
  );

  it('warns about unavailable autosave while retaining current edits and the usable OBS URL', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError'); });
    await mount();
    await edit(channel(), 'unsaved_channel');
    await act(async () => vi.advanceTimersByTime(300));
    expect(container.querySelector('[role="status"]')?.textContent).toContain('Автосохранение недоступно');
    expect(channel().value).toBe('unsaved_channel');
    expect(obs().searchParams.get('channel')).toBe('unsaved_channel');
  });

  it.each(['button', 'cancel', 'backdrop'])('dismisses the OBS help dialog through %s', async how => {
    await mount();
    await click('Ещё');
    await click('Как подключить OBS');
    const dialog = container.querySelector('dialog')!;
    expect(dialog.open).toBe(true);
    expect(dialog.textContent).toContain('источник «Браузер»');
    expect(dialog.textContent).toContain('400 × 600 px');
    await act(async () => {
      if (how === 'button') button('Закрыть окно', dialog).click();
      else if (how === 'cancel') dialog.dispatchEvent(new Event('cancel', { bubbles: true }));
      else dialog.click();
    });
    expect(container.querySelector('dialog')).toBeNull();
    expect(obs().searchParams.get('channel')).toBe('test');
  });
});
