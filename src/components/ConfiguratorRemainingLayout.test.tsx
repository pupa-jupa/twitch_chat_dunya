// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfiguratorV2 } from './ConfiguratorV2';
import type { OverlayConfig } from '../types/chat';

let root: Root;
let container: HTMLDivElement;
let launched: OverlayConfig[];

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  window.localStorage.clear();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  launched = [];
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  window.localStorage.clear();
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
async function click(text: string) { await act(async () => button(text).click()); }
async function section(title: string) {
  const heading = [...container.querySelectorAll<HTMLButtonElement>('button[aria-expanded]')]
    .find(element => element.firstElementChild?.textContent === title);
  if (!heading) throw new Error(`Missing section ${title}`);
  if (heading.getAttribute('aria-expanded') === 'false') await act(async () => heading.click());
  return heading.parentElement!;
}
function control(label: string, scope: ParentNode = container, type?: string) {
  const found = [...scope.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input,select')]
    .find(element => (element.getAttribute('aria-label') === label ||
      element.getAttribute('aria-labelledby')?.split(' ').some(id =>
        document.getElementById(id)?.firstChild?.textContent?.trim() === label)) &&
      (!type || element.type === type));
  if (!found) throw new Error(`Missing control ${label}`);
  return found;
}
async function change(label: string, value: string, scope?: ParentNode, type?: string) {
  const element = control(label, scope, type);
  await act(async () => {
    const prototype = element instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(element, value);
    element.dispatchEvent(new Event(element instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
    if (element.type === 'range') element.dispatchEvent(new Event('pointerup', { bubbles: true }));
  });
  await act(async () => vi.advanceTimersByTime(32));
}
async function toggle(label: string) {
  const found = container.querySelector<HTMLButtonElement>(`[role="switch"][aria-label="${label}"]`);
  if (!found) throw new Error(`Missing switch ${label}`);
  await act(async () => found.click());
}
function preview() { return container.querySelector<HTMLElement>('.configurator-preview')!; }
function message(name: string) {
  const token = [...preview().querySelectorAll('.chat-username-token')].find(node => node.textContent === name);
  if (!token) throw new Error(`Missing message by ${name}`);
  return token.closest<HTMLElement>('[data-chat-message-id]')!;
}
function bubble(name = 'q03b5q') { return message(name).querySelector<HTMLElement>('.cat-speech')!; }
async function eventMessage(label: string) {
  await click('Тестовые события');
  await click(label);
}
function ids() { return [...preview().querySelectorAll<HTMLElement>('[data-chat-message-id]')].map(element => element.dataset.chatMessageId); }
function params() { return new URL(control('URL для OBS Browser Source').value).searchParams; }
async function mount(query = '') {
  window.history.replaceState({}, '', `/editor?layoutTemplate=catBubble&hideAfter=0&enableParticles=false&maxMessages=20&${query}`);
  await act(async () => root.render(<ConfiguratorV2 onLaunchOverlay={config => launched.push(config)} />));
  await click('Пауза');
  await act(async () => vi.advanceTimersByTime(32));
}

describe('cat layout and behavior workflows', () => {
  it.each([
    ['right', 'right', '-39px', 'top', '50%'],
    ['top-right', 'right', '-14px', 'top', '-14px'],
    ['bottom-left', 'left', '-14px', 'bottom', '-14px'],
  ])('moves message decorations to %s without moving the frame decoration', async (position, edge, edgeOffset, axis, offset) => {
    await mount('messageDecorationPreset=cozyMug&messageDecorationSize=50&chatFrameDecorationPreset=pearlDots&chatFrameDecorationPosition=top-left');
    await click('Вид');
    const scope = await section('Украшение сообщения');
    await change('Позиция', position, scope);
    const image = message('4ouhuk53').querySelector<HTMLElement>('.message-decoration-asset')!;
    expect(image.style.getPropertyValue(edge)).toBe(edgeOffset);
    expect(image.style.getPropertyValue(edge === 'left' ? 'right' : 'left')).toBe('');
    expect(image.style.getPropertyValue(axis)).toBe(offset);
    expect(params().get('messageDecorationPosition')).toBe(position);
    expect(preview().querySelector<HTMLElement>('.chat-frame-decoration-asset')!.style.left).toBe('0px');
  });

  it.each([
    ['bottom-right', 'right', 'bottom', '0px', ''],
    ['center-left', 'left', 'top', '50%', 'translateY(-50%)'],
  ])('moves the single frame decoration to %s while preserving message history', async (position, edge, axis, offset, transform) => {
    await mount('chatFrameDecorationPreset=pearlDots');
    const before = ids();
    await click('Холст');
    await change('Позиция', position, await section('Украшение рамки'));
    const images = preview().querySelectorAll<HTMLElement>('.chat-frame-decoration-asset');
    expect(images).toHaveLength(1);
    expect(images[0].style.getPropertyValue(edge)).toBe('0px');
    expect(images[0].style.getPropertyValue(axis)).toBe(offset);
    expect(images[0].style.transform).toBe(transform);
    expect(params().get('chatFrameDecorationPosition')).toBe(position);
    expect(ids()).toEqual(before);
  });

  it('toggles hero emphasis and shimmer independently on event and role cards', async () => {
    await mount('eventCardTemplate=hero&heroEvents=true&enableShimmer=true&enableSubStyles=true');
    await eventMessage('Подписка');
    await click('Чат');
    await section('События');
    expect(bubble('NewSubscriber').classList.contains('event-card-hero-active')).toBe(true);
    expect(bubble('NewSubscriber').classList.contains('special-card-shimmer')).toBe(true);
    expect(bubble().classList.contains('special-card-shimmer')).toBe(false);
    await toggle('Выделять важные события');
    expect(bubble('NewSubscriber').classList.contains('event-card-hero-active')).toBe(false);
    expect(bubble('NewSubscriber').classList.contains('event-card-hero')).toBe(true);
    await click('Эффекты');
    await toggle('Блик на карточках');
    expect(preview().querySelector('.special-card-shimmer')).toBeNull();
    expect(params().get('heroEvents')).toBe('false');
    expect(params().get('enableShimmer')).toBe('false');
  });

  it('enables rainbow borders for a role without a premium card and preserves ordinary styling', async () => {
    await mount('enableRainbowBorder=false&enableModStyles=false');
    await eventMessage('Модератор');
    await click('Эффекты');
    await toggle('Радужная рамка');
    expect(bubble('Moderator').classList.contains('rainbow-border-active')).toBe(true);
    expect(bubble().classList.contains('rainbow-border-active')).toBe(false);
    expect(params().get('enableRainbowBorder')).toBe('true');
    await click('Чат');
    await section('Подсветка ролей');
    await toggle('Подсветка модераторов');
    expect(bubble('Moderator').style.background).toBe('rgba(255, 104, 46, 0.58)');
    expect(bubble('Moderator').classList.contains('rainbow-border-active')).toBe(false);
  });

  it('switches staggered reveal for existing messages without duplicating or replacing them', async () => {
    await mount('revealSequence=whole');
    const before = ids();
    await click('Эффекты');
    await change('Порядок появления', 'staggered');
    expect(bubble().classList.contains('message-staggered-reveal')).toBe(true);
    expect(bubble('AoiHinodeVT').classList.contains('message-staggered-reveal')).toBe(true);
    expect(params().get('revealSequence')).toBe('staggered');
    await change('Порядок появления', 'whole');
    expect(preview().querySelector('.message-staggered-reveal')).toBeNull();
    expect(ids()).toEqual(before);
  });

  it('orders events before broadcaster, moderator and ordinary messages then restores chronological history', async () => {
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(960);
    await mount('priorityMode=false');
    await eventMessage('Модератор');
    await eventMessage('Подписка');
    const chronological = ids();
    const author = (name: string) => message(name).dataset.chatMessageId;
    expect(chronological).toEqual(['NewSubscriber', 'Moderator', 'q03b5q', '4ouhuk53', 'AoiHinodeVT', 'frombebe'].map(author));
    await click('Чат');
    await toggle('Приоритет событий/ролей');
    expect(ids()).toEqual(['NewSubscriber', 'AoiHinodeVT', 'Moderator', 'q03b5q', '4ouhuk53', 'frombebe'].map(author));
    expect(params().get('priorityMode')).toBe('true');
    await toggle('Приоритет событий/ролей');
    expect(ids()).toEqual(chronological);
  });

  it('scales emote-only messages without scaling emotes embedded in ordinary text', async () => {
    await mount('emoteSize=28&emoteOnlyScale=1&enableSpamCollapse=false');
    await change('Тестовое сообщение', 'Смотрю ResidentSleeper');
    await click('Отправить');
    await change('Тестовое сообщение', 'LUL');
    await click('Отправить');
    await act(async () => vi.advanceTimersByTime(32));
    await click('Чат');
    await section('Эмоуты и бейджи');
    await change('Увеличение одиночных эмоутов', '2');
    const emoteOnly = preview().querySelector<HTMLElement>('.message-emote-only')!;
    expect(emoteOnly.querySelector<HTMLImageElement>('img[alt="LUL"]')!.style.maxHeight).toBe('56px');
    expect(preview().querySelector<HTMLImageElement>('img[alt="ResidentSleeper"]')!.style.maxHeight).toBe('28px');
    expect(params().get('emoteOnlyScale')).toBe('2');
  });

  it('changes sides and direction with one frame and unchanged message history', async () => {
    await mount('chatFrameDecorationPreset=pearlDots');
    const before = ids();
    const sides = () => [...preview().querySelectorAll<HTMLElement>('[data-cat-side]')].map(r => r.dataset.catSide);
    const original = sides();
    expect(original).toEqual(['right', 'left', 'right', 'left']);
    await click('Справа');
    expect(sides()).toEqual(Array(4).fill('right'));
    await click('Слева');
    expect(sides()).toEqual(Array(4).fill('left'));
    await click('По очереди');
    expect(sides()).toEqual(original);
    await click('Чат');
    await change('Направление', 'top-to-bottom');
    expect(message('q03b5q').parentElement!.style.flexDirection).toBe('column');
    await change('Направление', 'bottom-to-top');
    expect(message('q03b5q').parentElement!.style.flexDirection).toBe('column-reverse');
    expect(ids()).toEqual(before);
    expect(preview().querySelectorAll('.chat-frame-decoration-asset')).toHaveLength(1);
    expect(params().get('layoutTemplate')).toBe('catBubble');
    expect(params().get('layoutStyle')).toBe('vertical');
  });

  it('applies density to the responsive font and restores its original size', async () => {
    await mount('density=normal&fontSize=20&messagePadding=10&contrastGuard=false');
    const row = bubble().closest<HTMLElement>('.cat-row')!;
    const fontSize = () => Number(row.style.fontSize.match(/\* ([\d.]+)/)?.[1]);
    expect(fontSize()).toBe(20);
    await click('Холст');
    await change('Плотность', 'compact');
    expect(fontSize()).toBeCloseTo(15.2);
    await change('Плотность', 'relaxed');
    expect(fontSize()).toBeCloseTo(23.6);
    expect(params().get('density')).toBe('relaxed');
    await change('Плотность', 'normal');
    expect(fontSize()).toBe(20);
    expect(params().get('messagePadding')).toBe('10');
  });

  it('immediately limits the paused preview and restores retained messages when the limit increases', async () => {
    await mount();
    const original = ids();
    expect(original).toHaveLength(4);
    await click('Чат');
    await change('Макс. сообщений', '3');
    expect(ids()).toEqual(original.slice(0, 3));
    expect(params().get('maxMessages')).toBe('3');
    await change('Макс. сообщений', '20');
    expect(ids()).toEqual(original);
  });

  it('launches the edited effective configuration represented by the OBS URL, including frame border color', async () => {
    await mount('channel=layout');
    await click('Чат');
    await change('Макс. сообщений', '5');
    await click('Холст');
    await change('Плотность', 'relaxed');
    await section('Контейнер чата');
    await change('Стиль рамки', 'solid');
    await change('Цвет рамки контейнера', '#123456', undefined, 'text');
    const frame = message('q03b5q').parentElement!.parentElement!;
    expect(frame.style.borderColor).toBe('rgb(18, 52, 86)');
    const exported = params();
    expect(exported.get('chatFrameBorderColor')).toBe('#123456');
    await click('Открыть оверлей');
    expect(launched).toHaveLength(1);
    expect(launched[0]).toMatchObject({ layoutTemplate: 'catBubble', density: 'relaxed', maxMessages: 5, chatFrameStyle: 'solid', chatFrameBorderColor: '#123456' });
    for (const [key, value] of exported) {
      if (key === 'mode') { expect(value).toBe('overlay'); continue; }
      expect(String(launched[0][key as keyof OverlayConfig]), key).toBe(value);
    }
  });
});
