// @vitest-environment jsdom
import { act, StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OverlayConfig } from '../types/chat';
import { ConfiguratorV2 } from './ConfiguratorV2';

let root: Root;
let container: HTMLDivElement;
let launched: OverlayConfig[];
const clipboardDescriptor = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
const dialogDescriptors = Object.getOwnPropertyDescriptors(HTMLDialogElement.prototype);

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => window.setTimeout(() => callback(16), 16));
  vi.stubGlobal('cancelAnimationFrame', (id: number) => window.clearTimeout(id));
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true; } },
    close: { configurable: true, value(this: HTMLDialogElement) { this.open = false; } },
  });
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
  window.localStorage.clear();
  window.history.replaceState({}, '', '/editor?channel=original&theme=custom&fontSize=22&layoutTemplate=smsBubble&previewCanvasWidth=640&previewCanvasHeight=900&hideAfter=0&hideBots=false&animationIn=none&enableParticles=false');
  launched = [];
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  window.localStorage.clear();
  if (clipboardDescriptor) Object.defineProperty(navigator, 'clipboard', clipboardDescriptor);
  else Reflect.deleteProperty(navigator, 'clipboard');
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
  await act(async () => root.render(<ConfiguratorV2 onLaunchOverlay={config => launched.push(config)} />));
}
function button(label: string, scope: ParentNode = container): HTMLButtonElement {
  const found = [...scope.querySelectorAll<HTMLButtonElement>('button')].find(element =>
    element.textContent?.replace(/[▲▼]/g, '').trim() === label || element.getAttribute('aria-label') === label);
  if (!found) throw new Error(`Missing button: ${label}`);
  return found;
}
async function click(label: string, scope?: ParentNode) { await act(async () => button(label, scope).click()); }
function field<T extends HTMLInputElement | HTMLTextAreaElement>(label: string, type?: string): T {
  const found = [...container.querySelectorAll<T>('input,textarea')].find(element => {
    if (type && element.getAttribute('type') !== type) return false;
    const name = element.getAttribute('aria-label') ?? element.getAttribute('aria-labelledby')?.split(' ')
      .map(id => document.getElementById(id)?.textContent).join(' ');
    return name === label || name?.startsWith(`${label}(`);
  });
  if (!found) throw new Error(`Missing field: ${label}`);
  return found;
}
async function edit(element: HTMLInputElement | HTMLTextAreaElement, value: string) {
  await act(async () => {
    const prototype = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(element, value);
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
async function range(label: string, value: string) {
  const element = field<HTMLInputElement>(label, 'range');
  await edit(element, value);
  await act(async () => element.dispatchEvent(new Event('pointerup', { bubbles: true })));
}
function obs() { return new URL(field<HTMLInputElement>('URL для OBS Browser Source').value); }
function preview() { return container.querySelector<HTMLElement>('.configurator-preview')!; }
function handle(target: string) { return preview().querySelector<SVGGElement | HTMLButtonElement>(`[data-kiku-edit-target="${target}"]`)!; }
function cards() { return [...preview().querySelectorAll('[data-chat-message-id]')]; }
async function enterKiku() { await click('Стиль', container.querySelector('aside')!); await click('Kiku'); }
async function reload() {
  await act(async () => window.dispatchEvent(new Event('pagehide')));
  await act(async () => root.unmount());
  window.history.replaceState({}, '', '/editor');
  root = createRoot(container);
  await mount();
}
async function key(target: string, key: string, shiftKey = false) {
  await act(async () => handle(target).dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true })));
}

it('uses the exported Kiku history limit when adding messages to a one-card workspace', async () => {
  window.history.replaceState({}, '', '/editor?maxMessages=1&hideAfter=0&reducedMotion=true');
  await mount();
  await click('Пауза');
  await enterKiku();
  await click('Очистить');
  for (const label of ['Саб', 'Гифт', 'Bits']) await click(label);
  expect(obs().searchParams.get('maxMessages')).toBe('3');
  expect(cards()).toHaveLength(3);
  expect(obs().searchParams.get('reducedMotion')).toBe('true');
});

describe('configurator slider handoff', () => {
  it('copies, opens and saves the last input before any frame (StrictMode, repeated values)', async () => {
    const copied: string[] = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      writeText: async (v: string) => { copied.push(v); },
    } });
    await act(async () => root.render(<StrictMode><ConfiguratorV2 onLaunchOverlay={v => launched.push(v)} /></StrictMode>));
    await enterKiku();
    await act(async () => vi.advanceTimersByTime(301));
    const input = field<HTMLInputElement>('Макс. сообщений', 'range');
    for (const value of ['21', '22', '21']) await edit(input, value);
    await click('Copy URL');
    await click('Открыть', container.querySelector('aside')!);
    await click('Export JSON');
    await act(async () => window.dispatchEvent(new Event('pagehide')));
    const saved = JSON.parse(window.localStorage.getItem('twitch-chat-overlay.config.v3')!);
    expect({
      copy: new URL(copied[0]).searchParams.get('maxMessages'),
      open: launched[0].maxMessages, json: JSON.parse(copied[1]).maxMessages,
      saved: saved.config.maxMessages, savedWorkspace: saved.savedBeforeKiku.fontSize,
    }).toEqual({ copy: '21', open: 21, json: 21, saved: 21, savedWorkspace: 22 });
  });

  it('lets a partial import supersede only its own pending field, even at a repeated numeric value', async () => {
    await mount();
    await enterKiku();
    await click('Import JSON');
    await edit(field<HTMLTextAreaElement>('JSON для импорта'), '{"maxMessages":21}');
    const count = field<HTMLInputElement>('Макс. сообщений', 'range');
    const size = field<HTMLInputElement>('Размер текста', 'range');
    for (const value of ['21', '22']) await edit(count, value);
    await edit(size, '18');
    await click('Применить настройки');
    await act(async () => { count.dispatchEvent(new Event('pointerup', { bubbles: true })); vi.advanceTimersByTime(32); });
    expect([count.value, obs().searchParams.get('maxMessages'), size.value, obs().searchParams.get('fontSize')])
      .toEqual(['21', '21', '18', '18']);
    await reload();
    expect([obs().searchParams.get('maxMessages'), obs().searchParams.get('fontSize')]).toEqual(['21', '18']);
    await click('Другие темы');
    expect([obs().searchParams.get('theme'), obs().searchParams.get('fontSize')]).toEqual(['custom', '22']);
  });

  it('updates the OBS URL while dragging and persists the release value before the next frame', async () => {
    window.history.replaceState({}, '', '/editor?theme=kiku&maxMessages=20&channel=one');
    await mount();
    const input = field<HTMLInputElement>('Макс. сообщений', 'range');
    await act(async () => input.dispatchEvent(new Event('pointerdown', { bubbles: true })));
    for (const next of ['21', '22', '23']) await edit(input, next);
    expect(input.nextElementSibling?.textContent).toBe('23');
    expect(obs().searchParams.get('maxMessages')).toBe('20');
    await act(async () => vi.advanceTimersByTime(16));
    expect(obs().searchParams.get('maxMessages')).toBe('23');
    await edit(input, '24');
    await act(async () => input.dispatchEvent(new Event('pointerup', { bubbles: true })));
    expect(obs().searchParams.get('maxMessages')).toBe('24');
    await reload();
    expect(obs().searchParams.get('maxMessages')).toBe('24');
  });
});

describe('configurator color handoff', () => {
  const storageKey = 'twitch-chat-overlay.config.v3';
  async function start() {
    await mount();
    await enterKiku();
    await act(async () => {
      container.querySelector('aside')!.querySelectorAll<HTMLButtonElement>('button[aria-controls][aria-expanded="false"]').forEach(el => el.click());
      vi.advanceTimersByTime(301);
    });
    return field<HTMLInputElement>('Цвет текста', 'text');
  }

  it.each([['text', '#abc', '#aabbcc'], ['text', 'rgba(10,20,30,0.5)', 'rgba(10,20,30,0.5)'], ['color', '#aabbcc', '#aabbcc']] as const)(
    'keeps the last valid %s %s on pagehide before a frame, without earlier storage writes', async (kind, input, expected) => {
      await start();
      const writes = vi.spyOn(Storage.prototype, 'setItem');
      const control = field<HTMLInputElement>('Цвет текста', kind);
      await act(async () => control.focus()); await edit(control, input);
      expect(writes).not.toHaveBeenCalled();
      await act(async () => window.dispatchEvent(new Event('pagehide')));
      expect(JSON.parse(localStorage.getItem(storageKey)!).config.textColor).toBe(expected);
      await act(async () => vi.advanceTimersByTime(350));
      expect(writes).toHaveBeenCalledTimes(1);
    });

  it('uses the last valid input for Copy/Open/JSON, not its uncommitted display or later invalid draft', async () => {
    const copied: string[] = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (v: string) => { copied.push(v); } } });
    const control = await start();
    await act(async () => control.focus());
    for (const color of ['#abc', '#ccc', '#abc', '#g']) await edit(control, color);
    expect(control.value).toBe('#g');
    await click('Copy URL'); await click('Открыть', container.querySelector('aside')!); await click('Export JSON');
    expect([new URL(copied[0]).searchParams.get('textColor'), launched[0].textColor, JSON.parse(copied[1]).textColor])
      .toEqual(['#aabbcc', '#aabbcc', '#aabbcc']);
    await act(async () => control.blur());
    expect(control.value).toBe('#aabbcc');
  });

  it('lets an external import supersede a valid focused edit before its frame, without replaying on blur', async () => {
    const control = await start();
    await click('Import JSON');
    await edit(field<HTMLTextAreaElement>('JSON для импорта'), '{"textColor":"#445566"}');
    await act(async () => control.focus());
    await edit(control, '#abc');
    await click('Применить настройки');
    await act(async () => { control.blur(); vi.advanceTimersByTime(32); });
    expect([control.value, obs().searchParams.get('textColor')]).toEqual(['#445566', '#445566']);
  });
});

describe('oversize overlay handoff', () => {
  const key = 'twitch-chat-overlay.config.v3';
  const asset = 'data:image/png;base64,' + 'A'.repeat(800_000);
  const originals = { messageDecorationCustomUrl: asset + 'm', chatFrameDecorationCustomUrl: asset + 'f', bubbleSkinCustomUrl: asset + 'b' };
  async function openLarge() {
    window.history.replaceState({}, '', '/editor');
    localStorage.setItem(key, JSON.stringify({ config: { theme: 'dark', channel: 'large', ...originals }, savedBeforeKiku: null }));
    await mount();
    await act(async () => container.querySelector('aside')!.querySelectorAll<HTMLButtonElement>('button[aria-expanded="false"][aria-controls]').forEach(el => el.click()));
    return field<HTMLInputElement>('URL для OBS Browser Source').value;
  }
  it('opens no blank window or automatic clipboard write and preserves the full JSON and explicit raw-copy choice', async () => {
    const copied: string[] = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (v: string) => { copied.push(v); } } });
    const href = await openLarge();
    expect(href.length).toBeGreaterThan(2 * 1024 * 1024);
    await click('Открыть оверлей');
    expect(launched).toHaveLength(0);
    expect(copied).toHaveLength(0);
    expect(container.querySelector('dialog textarea')).toBeNull();
    expect(document.activeElement?.textContent).toBe('Копировать JSON настроек');
    await click('Копировать JSON настроек');
    const restored = JSON.parse(copied[0]);
    expect(Object.entries(originals).every(([k,v]) => restored[k] === v)).toBe(true);
    await click('Копировать');
    expect(copied).toHaveLength(1);
    await click('Копировать адрес как текст');
    expect(copied.length === 2 && copied[1] === href).toBe(true);
  });
  it('respects cancellation without discarding data, and exposes the full manual fallback only on request', async () => {
    const href = await openLarge();
    await click('Открыть оверлей'); await click('Закрыть окно');
    expect(container.querySelector('dialog')).toBeNull();
    await click('Копировать');
    expect(container.querySelector('dialog textarea')).toBeNull();
    await click('Копировать адрес как текст');
    const manual = field<HTMLTextAreaElement>('Текст для ручного копирования');
    expect(manual.readOnly && manual.value === href).toBe(true);
    expect(launched).toHaveLength(0);
  });
});

describe('Kiku workspace integration and restoration', () => {
  it('switches only Kiku typography and colors, persists both styles and restores the prior palette', async () => {
    window.history.replaceState({}, '', '/editor?theme=dark&channel=garden&mentionColor=%23123456');
    await mount();
    await enterKiku();
    await click('Комната 1920×1080');
    await range('Размер текста', '16');
    const shared = { channel: 'garden', kikuSceneMode: 'room', fontSize: '16', nicknameGradient: 'false',
      messageTextOpacity: '100', messageTextStrokeWidth: '0', repeatBadgeBgOpacity: '100' };
    const dark = { ...shared, textColor: '#383653', customUsernameColor: '#642D49', usernameFontSize: '10.5',
      kikuNameplateWidth: '136', mentionColor: '#72316A', textGlowIntensity: '0', timestampColor: '#504C6D',
      timestampOpacity: '100', repeatBadgeBg: '#62435E', repeatBadgeColor: '#FFFFFF' };
    const white = { ...shared, textColor: '#ffffff', customUsernameColor: '#ffffff', usernameFontSize: '7.75',
      kikuNameplateWidth: '78', mentionColor: '#ffeb3b', textGlowIntensity: '1', timestampColor: '#888888',
      timestampOpacity: '85', repeatBadgeBg: '#9146ff', repeatBadgeColor: '#ffffff' };
    const params = () => Object.fromEntries(obs().searchParams);
    expect(params()).toMatchObject(dark);
    expect(button('Тёмный текст').getAttribute('aria-pressed')).toBe('true');
    await range('Ширина плашки имени', '155');
    for (const label of ['Тёмный текст', 'Оригинал']) expect(button(label).getAttribute('aria-pressed')).toBe('false');
    await click('Оригинал');
    expect(params()).toMatchObject(white);
    await reload();
    expect(params()).toMatchObject(white);
    expect(button('Оригинал').getAttribute('aria-pressed')).toBe('true');
    await click('Тёмный текст');
    expect(params()).toMatchObject(dark);
    await reload();
    expect(params()).toMatchObject(dark);
    await click('Другие темы');
    expect(params()).toMatchObject({ theme: 'dark', mentionColor: '#123456' });
  });

  it('persists independent flower offsets and preserves them in partial imports and OBS URLs', async () => {
    window.history.replaceState({}, '', '/editor?theme=kiku&kikuFlowerOffsetX=25&kikuFlowerOffsetY=-12&hideAfter=0&animationIn=none');
    await mount();
    expect(obs().searchParams.get('kikuFlowerOffsetX')).toBe('25');
    await click('Редактировать композицию');
    await click('Цветочек');
    await key('flower', 'ArrowRight', true);
    expect(obs().searchParams.get('kikuFlowerOffsetX')).toBe('35');
    await reload();
    expect(obs().searchParams.get('kikuFlowerOffsetX')).toBe('35');
    expect(obs().searchParams.get('kikuFlowerOffsetY')).toBe('-12');
    await click('Import JSON');
    await edit(field<HTMLTextAreaElement>('JSON для импорта'), '{"kikuFlowerOffsetX":-20}');
    await click('Применить настройки');
    expect(obs().searchParams.get('kikuFlowerOffsetX')).toBe('-20');
    expect(obs().searchParams.get('kikuFlowerOffsetY')).toBe('-12');
  });
  it.each([false, true])('restores manual visual overrides of a named theme after Kiku (reload=%s)', async reloadBeforeExit => {
    window.history.replaceState({}, '', '/editor?theme=dark&channel=before&messageBg=%23123456&fontFamily=Georgia&messageBorderRadius=23&hideAfter=0&hideBots=false&animationIn=none&enableParticles=false');
    await mount();
    expect(Object.fromEntries(['messageBg', 'fontFamily', 'messageBorderRadius'].map(key => [key, obs().searchParams.get(key)])))
      .toEqual({ messageBg: '#123456', fontFamily: 'Georgia', messageBorderRadius: '23' });
    await enterKiku();
    await edit(field('Twitch канал'), 'after_kiku');
    await click('Скрывать ботов');
    await range('Макс. сообщений', '17');
    if (reloadBeforeExit) await reload();
    await click('Другие темы');
    expect(Object.fromEntries(['theme', 'channel', 'hideBots', 'maxMessages', 'messageBg', 'fontFamily', 'messageBorderRadius']
      .map(key => [key, obs().searchParams.get(key)]))).toEqual({
      theme: 'dark', channel: 'after_kiku', hideBots: 'true', maxMessages: '17',
      messageBg: '#123456', fontFamily: 'Georgia', messageBorderRadius: '23',
    });
    expect(preview().querySelector('[data-kiku-stage]')).toBeNull();
    const restoredBubble = preview().querySelector('.message-content-layer')!.parentElement!;
    expect(restoredBubble.style.fontFamily).toBe('Georgia');
    expect(restoredBubble.style.borderRadius).toBe('23px');
    await reload();
    expect(obs().searchParams.get('messageBg')).toBe('#123456');
    expect(obs().searchParams.get('fontFamily')).toBe('Georgia');
    expect(obs().searchParams.get('messageBorderRadius')).toBe('23');
  });

  it('restores a manually selected normal scene after a temporary Kiku scene', async () => {
    await mount();
    await click('Chatting', container.querySelector('aside')!);
    expect(obs().searchParams.get('sceneProfile')).toBe('chatting');
    expect(obs().searchParams.get('previewCanvasWidth')).toBe('430');
    expect(obs().searchParams.get('chatAnchor')).toBe('bottom-right');
    await enterKiku();
    await click('Комната 1920×1080');
    expect(preview().querySelector('[data-kiku-stage="room"]')).not.toBeNull();
    await click('Другие темы');
    expect(obs().searchParams.get('sceneProfile')).toBe('chatting');
    expect(obs().searchParams.get('previewCanvasWidth')).toBe('430');
    expect(obs().searchParams.get('previewCanvasHeight')).toBe('720');
    expect(obs().searchParams.get('layoutTemplate')).toBe('streamerCard');
    expect(obs().searchParams.get('chatAnchor')).toBe('bottom-right');
    const canvas = preview().querySelector<HTMLElement>('[style*="transform: scale"]')!;
    expect(canvas.style.width).toBe('430px');
    expect(canvas.style.height).toBe('720px');
    expect(preview().querySelector('[data-kiku-stage]')).toBeNull();
  });

  it('restores the saved normal design after reload while retaining operational Kiku edits', async () => {
    await mount();
    await enterKiku();
    expect(preview().querySelector('[data-kiku-stage="transparent"]')).not.toBeNull();
    await edit(field('Twitch канал'), '#Updated_Channel!');
    await range('Макс. сообщений', '17');
    await range('Размер текста', '17.5');
    await click('Скрывать ботов');
    await reload();
    expect(obs().searchParams.get('theme')).toBe('kiku');
    expect(obs().searchParams.get('fontSize')).toBe('17.5');
    await click('Другие темы');
    const params = obs().searchParams;
    expect(params.get('theme')).toBe('custom');
    expect(params.get('fontSize')).toBe('22');
    expect(params.get('layoutTemplate')).toBe('smsBubble');
    expect(params.get('previewCanvasWidth')).toBe('640');
    expect(params.get('previewCanvasHeight')).toBe('900');
    expect(params.get('channel')).toBe('updated_channel');
    expect(params.get('maxMessages')).toBe('17');
    expect(params.get('hideBots')).toBe('true');
    expect(preview().querySelector('[data-kiku-stage]')).toBeNull();
    await reload();
    expect(obs().searchParams.get('theme')).toBe('custom');
    expect(obs().searchParams.get('previewCanvasWidth')).toBe('640');
    expect(obs().searchParams.get('channel')).toBe('updated_channel');
  });

  it.each(['URL', 'saved workspace'])('leaves Kiku safely with no previous design from a %s', async source => {
    window.history.replaceState({}, '', '/editor?theme=kiku&channel=direct&kikuSceneMode=room&hideAfter=0');
    await mount();
    if (source === 'saved workspace') await reload();
    expect(preview().querySelector('[data-kiku-stage="room"]')).not.toBeNull();
    await click('Редактировать композицию');
    await click('Другие темы');
    expect(obs().searchParams.get('theme')).toBe('dark');
    expect(obs().searchParams.get('channel')).toBe('direct');
    expect(obs().searchParams.get('layoutTemplate')).not.toBe('kikuChat');
    expect(preview().querySelector('[data-kiku-stage]')).toBeNull();
    await enterKiku();
    expect(handle('chat')).toBeNull();
    expect(button('Редактировать композицию').getAttribute('aria-checked')).toBe('false');
  });

  it('pauses simulation during composition editing and resumes only after the explicit start action', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    await mount();
    await enterKiku();
    await click('Очистить');
    await click('Редактировать композицию');
    expect(button('Старт').disabled).toBe(true);
    await act(async () => vi.advanceTimersByTime(5000));
    expect(cards()).toHaveLength(0);
    await click('Редактировать композицию');
    expect(button('Старт').disabled).toBe(false);
    expect(handle('chat')).toBeNull();
    await act(async () => vi.advanceTimersByTime(5000));
    expect(cards()).toHaveLength(0);
    await click('Старт');
    await act(async () => vi.advanceTimersByTime(1500));
    expect(cards()).toHaveLength(1);
    expect(preview().querySelector('.kiku-message')).not.toBeNull();
  });

  it.each([false, true])('leaves composition editing after importing another theme (restart demo=%s)', async restart => {
    await mount();
    await enterKiku();
    await click('Редактировать композицию');
    await click('Import JSON');
    await edit(field('JSON для импорта'), '{"theme":"dark","layoutTemplate":"classicBubble"}');
    await click('Применить настройки');
    if (restart) await click('Старт');
    await enterKiku();
    expect(button('Редактировать композицию').getAttribute('aria-checked')).toBe('false');
    expect(button(restart ? 'Пауза' : 'Старт').disabled).toBe(false);
    if (restart) await click('Пауза');
    await click('Очистить');
    await act(async () => vi.advanceTimersByTime(5000));
    expect(cards()).toHaveLength(0);
  });

  it('moves selection off the frame after a scene import in composition mode', async () => {
    await mount();
    await enterKiku();
    await click('Редактировать композицию');
    await key('frame', 'ArrowRight');
    expect(handle('frame').getAttribute('aria-pressed')).toBe('true');
    await click('Import JSON');
    await edit(container.querySelector('textarea')!, '{"kikuSceneMode":"room"}');
    await click('Применить настройки');
    expect(handle('frame')).toBeNull();
    expect(handle('chat').getAttribute('aria-pressed')).toBe('true');
    await click('Прозрачный чат');
    expect(handle('chat').getAttribute('aria-pressed')).toBe('true');
  });

  it('applies preview keyboard edits to OBS and room layout and retains the available target after changing scenes', async () => {
    await mount();
    await enterKiku();
    await click('Редактировать композицию');
    await key('frame', 'ArrowRight', true);
    expect(preview().querySelector('[data-kiku-composition="frame"]')?.getAttribute('transform')).toBe('translate(10 0)');
    expect(obs().searchParams.get('kikuFrameOffsetX')).toBe('10');
    await click('Комната 1920×1080');
    expect(handle('frame')).toBeNull();
    expect(handle('chat').getAttribute('aria-pressed')).toBe('true');
    await key('chat', 'ArrowDown', true);
    expect(obs().searchParams.get('kikuChatOffsetY')).toBe('10');
    expect(field<HTMLInputElement>('Область чата: Y').value).toBe('10');
    expect(preview().querySelector<HTMLElement>('.kiku-room-chat-slot')!.style.top).toBe(`${29.9074 + 10 / 1080 * 100}%`);
    expect(obs().searchParams.get('previewCanvasWidth')).toBe('1920');
    await click('Прозрачный чат');
    expect(handle('chat').getAttribute('aria-pressed')).toBe('true');
    expect(handle('frame').getAttribute('aria-pressed')).toBe('false');
    expect(preview().querySelector('[data-kiku-layer="chat"] foreignObject')?.getAttribute('y')).toBe('333');
    await reload();
    expect(obs().searchParams.get('kikuChatOffsetY')).toBe('10');
    expect(preview().querySelector('[data-kiku-composition="frame"]')?.getAttribute('transform')).toBe('translate(10 0)');
  });

  it('persists real card-handle dragging in all preview cards and cancels movement when editing ends', async () => {
    await mount();
    await enterKiku();
    await click('Редактировать композицию');
    const owner = handle('nameplate') as SVGGElement;
    const captured = new Set<number>();
    owner.setPointerCapture = id => { captured.add(id); };
    owner.hasPointerCapture = id => captured.has(id);
    owner.releasePointerCapture = id => { captured.delete(id); };
    owner.ownerSVGElement!.getScreenCTM = () => ({ a: .5, b: 0, c: 0, d: .5 }) as DOMMatrix;
    const pointer = async (target: EventTarget, type: string, x: number, y: number) => {
      const event = new MouseEvent(type, { button: 0, clientX: x, clientY: y, bubbles: true, cancelable: true });
      Object.defineProperty(event, 'pointerId', { value: 7 });
      await act(async () => target.dispatchEvent(event));
    };
    await pointer(owner, 'pointerdown', 100, 100);
    await pointer(window, 'pointermove', 112, 95);
    await act(async () => vi.advanceTimersByTime(16));
    expect(obs().searchParams.get('kikuNameplateOffsetX')).toBe('24');
    expect(obs().searchParams.get('kikuNameplateOffsetY')).toBe('-10');
    expect(field<HTMLInputElement>('Плашка имени: X').value).toBe('24');
    const artwork = [...preview().querySelectorAll('.kiku-nameplate-artwork')];
    expect(artwork.length).toBeGreaterThan(1);
    expect(artwork.every(element => element.getAttribute('transform') === 'translate(24 -10)')).toBe(true);
    await pointer(window, 'pointermove', 140, 120);
    await click('Редактировать композицию');
    await pointer(window, 'pointermove', 150, 150);
    await act(async () => vi.advanceTimersByTime(16));
    expect(obs().searchParams.get('kikuNameplateOffsetX')).toBe('24');
    await reload();
    expect(preview().querySelector('.kiku-nameplate-artwork')?.getAttribute('transform')).toBe('translate(24 -10)');
  });

  it('uses the current Kiku design for panel copy, export, import and open actions', async () => {
    const copied: string[] = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      writeText: async (value: string) => { copied.push(value); },
      readText: async () => '{"channel":"imported_kiku","kikuSceneMode":"bubbles","kikuNameplateOffsetX":31}',
    } });
    await mount();
    await enterKiku();
    await range('Размер текста', '16.5');
    await click('Copy URL');
    expect(new URL(copied[0]).searchParams.get('theme')).toBe('kiku');
    expect(new URL(copied[0]).searchParams.get('fontSize')).toBe('16.5');
    expect(copied[0]).toBe(obs().href);
    await click('Export JSON');
    expect(JSON.parse(copied[1])).toMatchObject({ theme: 'kiku', channel: 'original', fontSize: 16.5 });
    await click('Import JSON');
    await click('Применить настройки');
    expect(obs().searchParams.get('channel')).toBe('imported_kiku');
    expect(preview().querySelector('[data-kiku-stage="bubbles"]')).not.toBeNull();
    expect(preview().querySelector('.kiku-nameplate-artwork')?.getAttribute('transform')).toBe('translate(31 0)');
    await click('Открыть', container.querySelector('aside')!);
    expect(launched).toHaveLength(1);
    expect(launched[0]).toMatchObject({ theme: 'kiku', channel: 'imported_kiku', kikuSceneMode: 'bubbles',
      previewCanvasWidth: 500, previewCanvasHeight: 790, kikuNameplateOffsetX: 31, fontSize: 16.5 });
    await click('Другие темы');
    expect(obs().searchParams.get('theme')).toBe('custom');
    expect(obs().searchParams.get('fontSize')).toBe('22');
    expect(obs().searchParams.get('channel')).toBe('imported_kiku');
  });

  it('uses an explicitly imported Kiku design as a new workspace after reload', async () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      readText: async () => '{"theme":"kiku","channel":"replacement","kikuSceneMode":"bubbles"}',
    } });
    await mount();
    await enterKiku();
    await click('Import JSON');
    await click('Применить настройки');
    await reload();
    expect(preview().querySelector('[data-kiku-stage="bubbles"]')).not.toBeNull();
    await click('Другие темы');
    expect(obs().searchParams.get('theme')).toBe('dark');
    expect(obs().searchParams.get('channel')).toBe('replacement');
    expect(obs().searchParams.get('layoutTemplate')).not.toBe('kikuChat');
    expect(preview().querySelector('[data-kiku-stage]')).toBeNull();
  });
});


describe('workspace persistence ownership', () => {
  const key = 'twitch-chat-overlay.config.v3';
  const seed = JSON.stringify({ channel: 'previous_workspace', theme: 'neon' });

  it.each(['idle timer', 'pagehide', 'storage temporarily unavailable'] as const)(
    'preserves an unread workspace without an edit on %s', async cause => {
      window.history.replaceState({}, '', '/editor');
      const storage = window.localStorage;
      storage.setItem(key, seed);
      if (cause === 'storage temporarily unavailable') {
        vi.spyOn(window, 'localStorage', 'get').mockImplementationOnce(() => { throw new Error('unavailable'); });
      } else {
        vi.spyOn(Storage.prototype, 'getItem').mockImplementationOnce(() => { throw new Error('unavailable'); });
      }
      await mount();
      if (cause === 'idle timer') await act(async () => vi.advanceTimersByTime(301));
      else await act(async () => window.dispatchEvent(new Event('pagehide')));
      expect(storage.getItem(key)).toBe(seed);
      await edit(field('Twitch канал'), 'intentional_edit');
      await act(async () => window.dispatchEvent(new Event('pagehide')));
      expect(storage.getItem(key)).toBe(seed);
      expect(container.textContent).toContain('Ваш черновик не сохранён');
      await click('Заменить сохранённые настройки');
      expect(JSON.parse(storage.getItem(key)!).config.channel).toBe('intentional_edit');
    },
  );

  it('retains a newer saved workspace on close of the idle editor', async () => {
    window.history.replaceState({}, '', '/editor');
    window.localStorage.setItem(key, seed);
    await mount();
    const newer = JSON.stringify({ channel: 'saved_by_another_tab' });
    window.localStorage.setItem(key, newer);
    await act(async () => window.dispatchEvent(new Event('pagehide')));
    expect(window.localStorage.getItem(key)).toBe(newer);
  });

  it('protects a newer workspace while an explicit URL import is waiting to save', async () => {
    window.localStorage.setItem(key, seed);
    window.history.replaceState({}, '', '/editor?channel=explicit_url');
    await mount();
    const newer = JSON.stringify({ channel: 'another_tab' });
    window.localStorage.setItem(key, newer);
    await act(async () => vi.advanceTimersByTime(301));
    expect(window.localStorage.getItem(key)).toBe(newer);
    expect(field('Twitch канал').value).toBe('explicit_url');
    await click('Заменить сохранённые настройки');
    expect(JSON.parse(window.localStorage.getItem(key)!).config.channel).toBe('explicit_url');
  });

  it('persists an explicit URL import and retries a failed write on close', async () => {
    window.localStorage.setItem(key, seed);
    window.history.replaceState({}, '', '/editor?channel=explicit_url');
    await mount();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => { throw new Error('temporarily full'); });
    await act(async () => vi.advanceTimersByTime(301));
    expect(window.localStorage.getItem(key)).toBe(seed);
    await act(async () => window.dispatchEvent(new Event('pagehide')));
    expect(JSON.parse(window.localStorage.getItem(key)!).config.channel).toBe('explicit_url');
  });
});
