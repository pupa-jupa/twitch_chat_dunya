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
function channel() { return container.querySelector<HTMLInputElement>('[placeholder="например: xqc"]')!; }
async function submit(text: string, keyboard = true) {
  const input = container.querySelector<HTMLInputElement>('[aria-label="Тестовое сообщение"]')!;
  await edit(input, text);
  if (keyboard) await act(async () => input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })));
  else await click('Enter');
}
async function pauseAndClear() { await click('Пауза'); await click('Очистить'); }

describe('general editor start and demo workflows', () => {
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

  it.each([null, JSON.stringify({ config: { channel: 'existing' }, savedBeforeKiku: null })])(
    'does not overwrite another tab before the initial autosave when starting with %s', async initial => {
      window.history.replaceState({}, '', '/editor');
      const key = 'twitch-chat-overlay.config.v3';
      if (initial !== null) window.localStorage.setItem(key, initial);
      await mount();
      const newer = JSON.stringify({ config: { channel: 'newer_tab' }, savedBeforeKiku: null });
      window.localStorage.setItem(key, newer);
      await act(async () => window.dispatchEvent(new Event('pagehide')));
      await act(async () => vi.advanceTimersByTime(300));
      expect(window.localStorage.getItem(key)).toBe(newer);

      await edit(channel(), 'explicit_edit');
      await act(async () => vi.advanceTimersByTime(300));
      expect(window.localStorage.getItem(key)).toBe(newer);
      expect(channel().value).toBe('explicit_edit');
      expect(container.textContent).toContain('Ваш черновик не сохранён');
      const newest = JSON.stringify({ config: { channel: 'another_save' }, savedBeforeKiku: null });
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
    await click('Поведение');
    await click('Фильтры');
    const toggle = container.querySelector<HTMLButtonElement>('[aria-label="Подсвечивать упоминания"]')!;
    if (toggle.getAttribute('aria-checked') === 'false') await act(async () => toggle.click());
    const mention = container.querySelector<HTMLInputElement>('[placeholder="имя канала"]')!;
    await edit(mention, '@ABCDEFGHIJKLMNOPQRSTUVWXYZ12345!');
    expect(mention.value).toBe('abcdefghijklmnopqrstuvwxy');
    expect(obs().searchParams.get('streamerName')).toBe('abcdefghijklmnopqrstuvwxy');
  });

  it.each([
    ['Clean OBS', 'gameplay', 'softStudio', 'none', 'classicBubble', 'vertical'],
    ['Broadcast', 'gameplay', 'sterileBroadcast', 'sterileBroadcast', 'compactLine', 'vertical'],
    ['Cozy art', 'chatting', 'pastelCloud', 'porcelainTea', 'smsBubble', 'vertical'],
    ['Minimal', 'gameplay', 'editorialInk', 'neutral', 'compactLine', 'vertical'],
    ['Ticker', 'horizontal', 'lofiDusk', 'vibe', 'compactLine', 'inline'],
  ])('applies %s as one coherent preset to the exported configuration', async (label, scene, style, assets, layout, layoutStyle) => {
    await mount();
    await click(label, container.querySelector('aside')!);
    const params = obs().searchParams;
    expect(params.get('theme')).toBe('custom');
    expect(params.get('sceneProfile')).toBe(scene);
    expect(params.get('stylePack')).toBe(style);
    expect(params.get('visualAssetPack')).toBe(assets);
    expect(params.get('layoutTemplate')).toBe(layout);
    expect(params.get('layoutStyle')).toBe(layoutStyle);
    expect(params.get('channel')).toBe('test');
    expect(button(label, container.querySelector('aside')!).getAttribute('aria-pressed')).toBe('true');
  });

  it('clears the selected recipe after a manual edit and retains the recipe styling across tabs', async () => {
    await mount();
    const aside = container.querySelector('aside')!;
    await click('Broadcast', aside);
    await edit(channel(), 'edited_channel');
    expect(button('Broadcast', aside).getAttribute('aria-pressed')).toBe('false');
    await click('Стиль', aside);
    await click('Ассеты', aside);
    await click('Старт', aside);
    expect(channel().value).toBe('edited_channel');
    expect(obs().searchParams.get('visualAssetPack')).toBe('sterileBroadcast');
    expect(obs().searchParams.get('messageStylePreset')).toBe('classic');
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
    expect(button('Enter').disabled).toBe(true);
  });

  it('keeps the spam sample free of randomly assigned privileges', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.21);
    await mount();
    await pauseAndClear();
    await click('Спам');
    expect(cards()[0].textContent).toContain('SpamBot');
    expect(cards()[0].querySelector('img[alt="moderator"]')).toBeNull();
  });

  it.each(['typed', 'injected'])('gives distinct identities to %s messages when the browser clock returns the same millisecond', async kind => {
    await mount();
    await pauseAndClear();
    if (kind === 'typed') { await submit('first', false); await submit('second', false); }
    else { await click('Мод'); await click('Спам'); }
    expect(cards()).toHaveLength(2);
    expect(new Set(cards().map(card => card.dataset.chatMessageId)).size).toBe(2);
    if (kind === 'typed') {
      expect(cards()[0].textContent).toContain('second');
      expect(cards()[1].textContent).toContain('first');
    }
  });

  it.each([
    ['Саб', 'sub'], ['Ресаб', 'resub'], ['Гифт', 'giftsub'],
    ['Гифт×10', 'massgift'], ['Bits', 'bits'], ['Рейд', 'raid'],
  ])('injects the %s event as the requested card type', async (label, event) => {
    await mount();
    await pauseAndClear();
    await click(label);
    expect(cards()).toHaveLength(1);
    expect(cards()[0].querySelector('[data-message-event-label]')?.getAttribute('data-message-event-label')).toBe(event);
  });

  it('pauses demo scheduling while hidden and resumes from a fresh interval when visible', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    await mount();
    await click('Очистить');
    await act(async () => vi.advanceTimersByTime(1499));
    expect(cards()).toHaveLength(0);
    await act(async () => vi.advanceTimersByTime(1));
    expect(cards()).toHaveLength(1);
    visibility.mockReturnValue('hidden');
    await act(async () => document.dispatchEvent(new Event('visibilitychange')));
    await act(async () => vi.advanceTimersByTime(10_000));
    expect(cards()).toHaveLength(1);
    visibility.mockReturnValue('visible');
    await act(async () => document.dispatchEvent(new Event('visibilitychange')));
    await act(async () => vi.advanceTimersByTime(1500));
    expect(cards()).toHaveLength(2);
    await click('Пауза');
    await act(async () => vi.advanceTimersByTime(10_000));
    expect(cards()).toHaveLength(2);
  });
});

describe('general preview and application boundaries', () => {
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
    expect([...container.querySelectorAll<HTMLElement>('.configurator-preview div')].some(element => element.style.backgroundColor === 'rgb(0, 177, 64)')).toBe(true);
    await click('Прозрачность');
    expect(button('Хромакей').getAttribute('aria-pressed')).toBe('false');
    expect(button('Прозрачность').getAttribute('aria-pressed')).toBe('true');
    expect(obs().href).toBe(original);
  });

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
    await click('README');
    const dialog = container.querySelector('dialog')!;
    expect(dialog.open).toBe(true);
    expect(dialog.textContent).toContain('Browser Source');
    await act(async () => {
      if (how === 'button') button('Закрыть окно', dialog).click();
      else if (how === 'cancel') dialog.dispatchEvent(new Event('cancel', { bubbles: true }));
      else dialog.click();
    });
    expect(container.querySelector('dialog')).toBeNull();
    expect(obs().searchParams.get('channel')).toBe('test');
  });
});
