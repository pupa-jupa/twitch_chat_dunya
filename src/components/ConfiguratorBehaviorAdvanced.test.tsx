// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfiguratorV2 } from './ConfiguratorV2';
import type { TwitchSocket } from '../utils/twitchChatClient';

class BehaviorSocket implements TwitchSocket {
  static instances: BehaviorSocket[] = [];
  readyState = 0;
  onopen: TwitchSocket['onopen'] = null;
  onmessage: TwitchSocket['onmessage'] = null;
  onerror: TwitchSocket['onerror'] = null;
  onclose: TwitchSocket['onclose'] = null;
  constructor() { BehaviorSocket.instances.push(this); }
  send() {}
  close() { this.readyState = 3; }
  open() { this.readyState = 1; this.onopen?.call(this as unknown as WebSocket, new Event('open')); }
  receive(data: string) { this.onmessage?.call(this as unknown as WebSocket, new MessageEvent('message', { data })); }
}

let root: Root;
let container: HTMLDivElement;
const dialogDescriptors = Object.getOwnPropertyDescriptors(HTMLDialogElement.prototype);

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true; } },
    close: { configurable: true, value(this: HTMLDialogElement) { this.open = false; } },
  });
  window.history.replaceState({}, '', '/editor?layoutTemplate=catBubble&hideAfter=0&enableParticles=false');
  window.localStorage.clear();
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
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function button(text: string) {
  const found = [...container.querySelectorAll<HTMLButtonElement>('button')]
    .find(element => (element.getAttribute('aria-label') ?? element.textContent?.replace(/[▲▼]/g, '').trim()) === text);
  if (!found) throw new Error(`Missing button ${text}`);
  return found;
}

function control<T extends HTMLInputElement | HTMLSelectElement = HTMLInputElement>(label: string, type?: string): T {
  const found = [...container.querySelectorAll<T>('input, select')].find(element =>
    (element.getAttribute('aria-label') === label || element.getAttribute('aria-labelledby')?.split(' ')
      .some(id => {
        const labelledBy = document.getElementById(id);
        return labelledBy?.textContent?.trim() === label || labelledBy?.firstChild?.textContent?.trim() === label;
      })) &&
    (!type || element.getAttribute('type') === type));
  if (!found) throw new Error(`Missing control ${label}`);
  return found;
}

async function click(text: string) { await act(async () => button(text).click()); }
async function toggle(label: string) {
  await act(async () => container.querySelector<HTMLButtonElement>(`[role="switch"][aria-label="${label}"]`)!.click());
}
async function change(label: string, value: string, type?: string) {
  const element = control(label, type);
  await act(async () => {
    const prototype = element instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(element, value);
    element.dispatchEvent(new Event(element instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
    if (element.type === 'range') element.dispatchEvent(new Event('pointerup', { bubbles: true }));
  });
}
function params() { return new URL(control('URL для OBS Browser Source').value).searchParams; }
function preview() { return container.querySelector<HTMLDivElement>('.configurator-preview')!; }
function message(author: string) {
  return [...preview().querySelectorAll<HTMLDivElement>('[data-chat-message-id]')]
    .find(row => row.querySelector('.cat-name')?.textContent === author) ?? null;
}
async function inject(label: string) {
  await click('Тестовые события');
  await click(label);
}
async function mount(query = '') {
  if (query) window.history.replaceState({}, '', `/editor?layoutTemplate=catBubble&hideAfter=0&enableParticles=false&${query}`);
  await act(async () => root.render(<ConfiguratorV2 onLaunchOverlay={() => {}} />));
  await click('Пауза');
  await act(async () => vi.advanceTimersByTime(32));
}
async function send(text: string) {
  await change('Тестовое сообщение', text);
  await click('Отправить');
  await act(async () => vi.advanceTimersByTime(32));
}

describe('behavior controls through the real editor', () => {
  it('hides emote images with readable fallback text and retains their selected size when restored', async () => {
    await mount('showEmotes=true');
    await send('Смотрю ResidentSleeper KEKW');
    await click('Чат');
    await click('Эмоуты и бейджи');
    await change('Размер эмоутов', '44');
    expect(message('You')?.querySelector<HTMLImageElement>('img[alt="ResidentSleeper"]')?.style.maxHeight).toBe('44px');
    await toggle('Показывать эмоуты');
    expect(preview().querySelector('img[alt="ResidentSleeper"]')).toBeNull();
    expect(message('You')?.textContent).toContain('ResidentSleeper KEKW');
    expect(params().get('showEmotes')).toBe('false');
    expect([...container.querySelectorAll('[aria-labelledby]')].some(element => document.getElementById(element.getAttribute('aria-labelledby')!)?.textContent === 'Размер эмоутов')).toBe(false);
    await toggle('Показывать эмоуты');
    expect(control('Размер эмоутов').value).toBe('44');
    expect(message('You')?.querySelector<HTMLImageElement>('img[alt="ResidentSleeper"]')?.style.maxHeight).toBe('44px');
    expect(params().get('emoteSize')).toBe('44');
  });

  it('edits badge placement and presentation, preserving conditional badge size after hiding badges', async () => {
    await mount('showBadges=true&badgeStyle=native&badgePosition=beforeName');
    await inject('Модератор');
    await click('Чат');
    await click('Эмоуты и бейджи');
    await change('Размер бейджей', '26');
    await change('Непрозрачность бейджей', '55');
    await change('Стиль бейджей', 'mono');
    await change('Позиция бейджей', 'right');
    const badge = () => message('Moderator')?.querySelector<HTMLImageElement>('img[alt="moderator"]');
    expect(badge()?.style.width).toBe('26px');
    expect(badge()?.parentElement?.style.opacity).toBe('0.55');
    expect(badge()?.parentElement?.style.filter).toBe('grayscale(1) contrast(1.2)');
    expect(badge()?.parentElement?.previousElementSibling?.classList.contains('chat-username-token')).toBe(true);
    expect(params().get('badgePosition')).toBe('right');
    expect(params().get('badgeSize')).toBe('26');
    expect(params().get('badgeOpacity')).toBe('55');
    expect(params().get('badgeStyle')).toBe('mono');
    await toggle('Показывать бейджи');
    expect(badge()).toBeNull();
    expect(params().get('showBadges')).toBe('false');
    await toggle('Показывать бейджи');
    expect(control('Размер бейджей').value).toBe('26');
    expect(badge()?.style.width).toBe('26px');
    await change('Стиль бейджей', 'hidden');
    expect(badge()).toBeNull();
    await change('Стиль бейджей', 'grouped');
    expect(badge()?.parentElement?.classList.contains('badge-grouped')).toBe(true);
  });

  it('filters real IRC bot messages and merges consecutive messages by the same author through editor toggles', async () => {
    BehaviorSocket.instances = [];
    vi.stubGlobal('WebSocket', BehaviorSocket);
    await mount('channel=test&hideBots=false&collapseSameUser=false&enableSpamCollapse=false');
    await click('Живой');
    const socket = BehaviorSocket.instances[0];
    await act(async () => {
      socket.open();
      socket.receive(':tmi.twitch.tv ROOMSTATE #test');
      socket.receive('@id=bot;display-name=Nightbot :nightbot!n@host PRIVMSG #test :bot unique notice');
      socket.receive('@id=first;display-name=Viewer :viewer!v@host PRIVMSG #test :first unique line');
      socket.receive('@id=second;display-name=Viewer :viewer!v@host PRIVMSG #test :second unique line');
      vi.advanceTimersByTime(32);
    });
    expect(preview().querySelectorAll('[data-chat-message-id]').length).toBe(3);
    await click('Чат');
    await toggle('Скрывать ботов');
    expect(preview().textContent).not.toContain('bot unique notice');
    expect(preview().querySelectorAll('[data-chat-message-id]').length).toBe(2);
    expect(params().get('hideBots')).toBe('true');
    await toggle('Объединять сообщения автора');
    expect(preview().querySelectorAll('[data-chat-message-id]').length).toBe(1);
    expect(preview().textContent).toContain('first unique line / second unique line');
    expect(params().get('collapseSameUser')).toBe('true');
    await toggle('Объединять сообщения автора');
    expect(preview().querySelectorAll('[data-chat-message-id]').length).toBe(2);
    await toggle('Скрывать ботов');
    expect(preview().textContent).toContain('bot unique notice');
    expect(preview().querySelectorAll('[data-chat-message-id]').length).toBe(3);
  });

  it('replaces and hides links in existing preview messages while preserving replacement text across mode changes', async () => {
    await mount();
    await send('Read https://example.com/guide today');
    await click('Чат');
    await change('Ссылки', 'replace');
    const limit = 'x'.repeat(999);
    await change('Текст замены', limit + '🙂');
    expect(control('Текст замены').value).toBe(limit);
    expect(params().get('linkReplacement')).toBe(limit);
    await change('Текст замены', '[guide]');
    expect(preview().textContent).toContain('Read [guide] today');
    expect(preview().textContent).not.toContain('https://example.com/guide');
    expect(params().get('linkHandling')).toBe('replace');
    expect(params().get('linkReplacement')).toBe('[guide]');
    await change('Ссылки', 'hide');
    expect(preview().textContent).not.toContain('[guide]');
    await change('Ссылки', 'show');
    expect(preview().textContent).toContain('https://example.com/guide');
    await change('Ссылки', 'replace');
    expect(control('Текст замены').value).toBe('[guide]');
    expect(preview().textContent).toContain('[guide]');
  });

  it('sanitizes the mention target and applies the selected mention color to the preview', async () => {
    await mount();
    await send('Hello @test_channel!');
    await click('Чат');
    await toggle('Подсвечивать упоминания');
    await change('Ник для упоминаний', 'Test_Channel!');
    await change('Цвет упоминания', '#123456', 'text');
    await act(async () => vi.advanceTimersByTime(32));
    expect(params().get('streamerName')).toBe('test_channel');
    expect(params().get('mentionColor')).toBe('#123456');
    expect(preview().querySelector<HTMLSpanElement>('.message-mention-token')?.style.color).toBe('rgb(18, 52, 86)');
    await toggle('Подсвечивать упоминания');
    expect(preview().querySelector('.message-mention-token')).toBeNull();
  });

  it('does not let a filtered command evict the last visible demo message', async () => {
    await mount('maxMessages=1&hideCommands=true');
    await send('visible demo');
    await send('!hidden');
    expect(preview().textContent).toContain('visible demo');
    expect(preview().textContent).not.toContain('!hidden');
  });

  it('hides commands and restores the same preview message when the filter is disabled', async () => {
    await mount('hideCommands=false');
    await send('!unique_command');
    await click('Чат');
    expect(preview().textContent).toContain('!unique_command');
    await toggle('Скрывать команды (!)');
    expect(params().get('hideCommands')).toBe('true');
    expect(preview().textContent).not.toContain('!unique_command');
    await toggle('Скрывать команды (!)');
    expect(preview().textContent).toContain('!unique_command');
  });

  it('reveals timestamp controls conditionally and updates the rendered time label', async () => {
    await mount('showTimestamp=false');
    await click('Чат');
    expect(preview().querySelector('[data-message-timestamp]')).toBeNull();
    await toggle('Показывать время');
    await change('Размер времени', '17');
    await change('Непрозрачность времени', '45');
    const timestamp = preview().querySelector<HTMLSpanElement>('[data-message-timestamp]');
    expect(timestamp?.textContent).toMatch(/\d\d:\d\d/);
    expect(timestamp?.style.fontSize).toBe('17px');
    expect(timestamp?.style.opacity).toBe('0.45');
    expect(params().get('timestampFontSize')).toBe('17');
    await toggle('Показывать время');
    expect(preview().querySelector('[data-message-timestamp]')).toBeNull();
  });

  it('changes event presentation and label typography without styling ordinary messages as events', async () => {
    await mount();
    await click('Чат');
    await click('События');
    await inject('Подписка');
    await change('Шаблон события', 'hero');
    await change('Размер подписи события', '21');
    await change('Множитель времени', '2.5');
    expect(message('NewSubscriber')?.querySelector('.event-card-hero')).toBeTruthy();
    expect(message('q03b5q')?.querySelector('.event-card-hero')).toBeNull();
    expect(message('NewSubscriber')?.querySelector('.event-card-hero-active')).toBeTruthy();
    await toggle('Выделять важные события');
    expect(message('NewSubscriber')?.querySelector('.event-card-hero-active')).toBeNull();
    expect(params().get('heroEvents')).toBe('false');
    expect(message('NewSubscriber')?.querySelector<HTMLSpanElement>('[data-message-event-label]')?.style.fontSize).toBe('21px');
    expect(params().get('eventDurationMultiplier')).toBe('2.5');
    await change('Вид подписи события', 'icon');
    expect(params().get('eventLabelMode')).toBe('icon');
    expect(message('NewSubscriber')?.querySelector('[data-message-event-label]')?.textContent).toBe('✨');
  });

  it('applies animation selection and speed to preview wrappers and honors reduced motion', async () => {
    await mount();
    await click('Эффекты');
    await change('Появление', 'slideRight');
    await change('Исчезновение', 'shrinkOut');
    await change('Длительность анимации', '620');
    await change('Характер движения', 'snap');
    await change('Тестовое сообщение', 'New message');
    await click('Отправить');
    const animation = () => message('You')?.querySelector<HTMLDivElement>('.cat-viewport')?.style.animation;
    expect(animation()).toBe('chatSlideRight 620ms cubic-bezier(0.2,0,0,1) both');
    expect(params().get('animationOut')).toBe('shrinkOut');
    expect(params().get('animationSpeed')).toBe('620');
    await toggle('Уменьшить движение');
    expect(animation()).toBe('chatSlideRight 1ms linear both');
    expect(params().get('reducedMotion')).toBe('true');
  });

  it('limits particle bursts to event messages and removes them when particles are disabled', async () => {
    await mount();
    await click('Эффекты');
    await change('Частицы', 'events');
    await toggle('Частицы при появлении');
    await inject('Подписка');
    await inject('Модератор');
    await act(async () => vi.advanceTimersByTime(32));
    expect(message('NewSubscriber')?.querySelectorAll('.chat-particle').length).toBeGreaterThan(0);
    expect(message('Moderator')?.querySelectorAll('.chat-particle').length).toBe(0);
    expect(params().get('particleMode')).toBe('events');
    await toggle('Частицы при появлении');
    expect(preview().querySelectorAll('.chat-particle').length).toBe(0);
  });

  it('changes role styling independently for moderators, subscribers, streamer and bits', async () => {
    await mount('maxMessages=10&enableModStyles=true&enableSubStyles=true&enableBroadcasterStyle=true&enableBitsStyles=true');
    await inject('Модератор');
    await click('Чат');
    await click('События');
    const fills = (author: string) => ['.cat-name', '.cat-speech'].map(selector =>
      message(author)?.querySelector<HTMLElement>(selector)?.style.background);
    const regular = fills('q03b5q');
    const accent = fills('Moderator');
    expect(accent[0]).toContain('255, 104, 46');
    expect(accent[1]).toContain('255, 104, 46');
    await click('Подсветка ролей');
    await toggle('Подсветка модераторов');
    expect(fills('Moderator')).toEqual(regular);
    expect(fills('AoiHinodeVT')).toEqual(accent);
    expect(params().get('enableModStyles')).toBe('false');
    await toggle('Выделять стримера');
    expect(fills('AoiHinodeVT')).toEqual(regular);
    expect(params().get('enableBroadcasterStyle')).toBe('false');
    await inject('Подписка');
    await inject('Bits');
    for (const [label, author, event, key] of [
      ['Выделять подписки', 'NewSubscriber', 'sub', 'enableSubStyles'],
      ['Карточки Bits', 'GenerousCheer', 'bits', 'enableBitsStyles'],
    ]) {
      expect(message(author)?.querySelector('[data-message-event-label]')?.getAttribute('data-message-event-label')).toBe(event);
      await toggle(label);
      expect(message(author)?.querySelector('[data-message-event-label]')).toBeNull();
      expect(params().get(key)).toBe('false');
    }
    expect(preview().textContent).toContain('Спасибо за стрим! Очень круто!');
  });

  it('collapses repeated emotes into a customizable repeat badge and restores them when disabled', async () => {
    await mount('enableSpamCollapse=false');
    await send('LUL LUL LUL LUL');
    const emotesBefore = preview().querySelectorAll('img[alt="LUL"]').length;
    await click('Чат');
    await toggle('Сжатие спама эмоутов');
    await change('Размер счётчика повторов', '19');
    const badge = preview().querySelector<HTMLSpanElement>('[data-message-repeat-badge]');
    expect(badge?.textContent).toContain('4');
    expect(badge?.style.fontSize).toBe('19px');
    expect(preview().querySelectorAll('img[alt="LUL"]').length).toBe(emotesBefore - 3);
    expect(params().get('repeatBadgeFontSize')).toBe('19');
    await toggle('Сжатие спама эмоутов');
    expect(preview().querySelector('[data-message-repeat-badge]')).toBeNull();
    expect(preview().querySelectorAll('img[alt="LUL"]').length).toBe(emotesBefore);
  });

  it('keeps events visible for their selected duration multiplier after ordinary messages expire', async () => {
    await mount('animationOut=none');
    await click('Чат');
    await click('События');
    await change('Множитель времени', '2.5');
    await change('Скрывать через', '2');
    await click('Очистить');
    await click('Старт');
    await inject('Подписка');
    await change('Тестовое сообщение', 'Short');
    await click('Отправить');
    expect(message('You')?.textContent).toContain('Short');
    await act(async () => vi.advanceTimersByTime(2000));
    expect(message('You')).toBeNull();
    expect(message('NewSubscriber')).not.toBeNull();
    await act(async () => vi.advanceTimersByTime(2999));
    expect(message('NewSubscriber')).not.toBeNull();
    await act(async () => vi.advanceTimersByTime(1));
    expect(message('NewSubscriber')).toBeNull();
    expect(params().get('eventDurationMultiplier')).toBe('2.5');
  });
});

describe('OBS composition and advanced diagnostics through the real editor', () => {
  it('updates canvas dimensions, safe area and direction in the preview and OBS URL', async () => {
    await mount();
    await click('Холст');
    await change('Ширина', '960');
    await change('Высота', '720');
    await change('Отступ по горизонтали', '38');
    await change('Отступ по вертикали', '26');
    const anchors = container.querySelector('[role="group"][aria-label="Положение чата"]')!;
    expect([...anchors.querySelectorAll('button')].map(x => x.getAttribute('aria-label'))).toEqual([
      'Слева сверху', 'Справа сверху', 'Слева по центру', 'Справа по центру', 'Слева снизу', 'Справа снизу',
    ]);
    await click('Справа сверху');
    expect(anchors.querySelectorAll('[aria-pressed="true"]')).toHaveLength(1);
    expect(button('Справа сверху').getAttribute('aria-pressed')).toBe('true');
    await click('Чат');
    await change('Направление', 'top-to-bottom');
    const canvas = [...preview().querySelectorAll<HTMLDivElement>('div')].find(element => element.style.transformOrigin === 'top left');
    expect(canvas?.style.width).toBe('960px');
    expect(canvas?.style.height).toBe('720px');
    const overlay = [...preview().querySelectorAll<HTMLDivElement>('div')].find(element => element.style.padding === '26px 38px');
    expect(overlay?.style.alignItems).toBe('flex-end');
    expect(overlay?.style.justifyContent).toBe('flex-start');
    expect(message('q03b5q')?.parentElement?.style.flexDirection).toBe('column');
    expect(params().get('previewCanvasWidth')).toBe('960');
    expect(params().get('previewCanvasHeight')).toBe('720');
    expect(params().get('safeAreaX')).toBe('38');
    expect(params().get('safeAreaY')).toBe('26');
    expect(params().get('chatAnchor')).toBe('top-right');
  });

  it('applies frame geometry and color immediately to the preview container', async () => {
    await mount();
    await click('Холст');
    await click('Контейнер чата');
    await change('Стиль рамки', 'solid');
    await change('Фон контейнера', '#112233', 'text');
    await change('Непрозрачность контейнера', '80');
    await change('Внутренний отступ', '19');
    await change('Скругление', '25');
    await act(async () => vi.advanceTimersByTime(32));
    const frame = message('q03b5q')?.parentElement?.parentElement;
    expect(frame?.style.padding).toBe('19px');
    expect(frame?.style.borderRadius).toBe('25px');
    expect(frame?.style.background).toBe('rgba(17, 34, 51, 0.8)');
    expect(params().get('chatFrameBg')).toBe('#112233');
    expect(params().get('chatFrameStyle')).toBe('solid');
  });

  it('enforces a readable font minimum and removes its diagnostic when contrast guard is disabled', async () => {
    await mount('fontSize=12&minReadableFontSize=16&contrastGuard=true');
    await click('Текст');
    await click('Читаемость');
    await change('Мин. размер шрифта', '23');
    await change('Режим читаемости', 'highContrast');
    await change('Длинные слова', 'wrap');
    expect(params().get('minReadableFontSize')).toBe('23');
    expect(params().get('readabilityMode')).toBe('highContrast');
    expect(message('q03b5q')?.querySelector<HTMLDivElement>('.cat-row')?.style.fontSize).toBe('calc(var(--cat-unit) * 23)');
    await click('Ещё');
    await click('Проверка настроек');
    expect(container.textContent).toContain('Размер шрифта 12 px меньше выбранного минимума 23 px.');
    await click('Закрыть окно');
    await toggle('Защита контраста');
    await click('Ещё');
    await click('Проверка настроек');
    expect(container.textContent).not.toContain('меньше выбранного минимума');
    expect(params().get('contrastGuard')).toBe('false');
  });
});
