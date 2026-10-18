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
    .find(element => element.textContent?.replace(/[▲▼]/g, '').trim() === text);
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
function message(id: string) { return preview().querySelector<HTMLElement>(`[data-chat-message-id="${id}"]`)!; }
function bubble(id = 'demo_4') { return message(id).querySelector<HTMLElement>('.message-content-layer')!.parentElement!; }
function ids() { return [...preview().querySelectorAll<HTMLElement>('[data-chat-message-id]')].map(element => element.dataset.chatMessageId); }
function params() { return new URL(control('URL для OBS Browser Source').value).searchParams; }
async function mount(query = '') {
  window.history.replaceState({}, '', `/editor?theme=dark&hideAfter=0&enableParticles=false&maxMessages=20&${query}`);
  await act(async () => root.render(<ConfiguratorV2 onLaunchOverlay={config => launched.push(config)} />));
  await click('Пауза');
  await act(async () => vi.advanceTimersByTime(32));
}

describe('remaining ordinary configurator layout and behavior workflows', () => {
  it.each([
    ['right', 'right', '-39px', 'top', '50%'],
    ['top-right', 'right', '-14px', 'top', '-14px'],
    ['bottom-left', 'left', '-14px', 'bottom', '-14px'],
  ])('moves message decorations to %s without moving the frame decoration', async (position, edge, edgeOffset, axis, offset) => {
    await mount('messageDecorationPreset=cozyMug&messageDecorationSize=50&chatFrameDecorationPreset=pearlDots&chatFrameDecorationPosition=top-left');
    await click('Ассеты');
    const scope = await section('Message decoration');
    await change('Позиция', position, scope);
    const image = message('demo_4').querySelector<HTMLElement>('.message-decoration-asset')!;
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
    await click('Ассеты');
    await change('Позиция', position, await section('Frame decoration'));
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
    await click('Поведение');
    expect(bubble('demo_1').classList.contains('event-card-hero-active')).toBe(true);
    expect(bubble('demo_1').classList.contains('special-card-shimmer')).toBe(true);
    expect(bubble().classList.contains('special-card-shimmer')).toBe(false);
    await toggle('Hero для важных событий');
    expect(bubble('demo_1').classList.contains('event-card-hero-active')).toBe(false);
    expect(bubble('demo_1').classList.contains('event-card-hero')).toBe(true);
    await toggle('Shimmer');
    expect(preview().querySelector('.special-card-shimmer')).toBeNull();
    expect(params().get('heroEvents')).toBe('false');
    expect(params().get('enableShimmer')).toBe('false');
  });

  it('enables rainbow borders for a role without a premium card and preserves ordinary styling', async () => {
    await mount('enableRainbowBorder=false&enableModStyles=false');
    await click('Поведение');
    await toggle('Радужная рамка');
    expect(bubble('demo_2').classList.contains('rainbow-border-active')).toBe(true);
    expect(bubble().classList.contains('rainbow-border-active')).toBe(false);
    expect(params().get('enableRainbowBorder')).toBe('true');
    await toggle('Акцент модераторов');
    expect(bubble('demo_2').classList.contains('mod-card')).toBe(true);
    expect(bubble('demo_2').classList.contains('rainbow-border-active')).toBe(false);
  });

  it('switches staggered reveal for existing messages without duplicating or replacing them', async () => {
    await mount('revealSequence=whole');
    const before = ids();
    await click('Поведение');
    await section('Анимации');
    await change('Reveal sequence', 'staggered');
    expect(bubble().classList.contains('message-staggered-reveal')).toBe(true);
    expect(bubble('demo_1').classList.contains('message-staggered-reveal')).toBe(true);
    expect(params().get('revealSequence')).toBe('staggered');
    await change('Reveal sequence', 'whole');
    expect(preview().querySelector('.message-staggered-reveal')).toBeNull();
    expect(ids()).toEqual(before);
  });

  it('orders events before broadcaster, moderator and ordinary messages then restores chronological history', async () => {
    await mount('priorityMode=false');
    const chronological = ['demo_8', 'demo_7', 'demo_6', 'demo_5', 'demo_4', 'demo_3', 'demo_2', 'demo_1'];
    expect(ids()).toEqual(chronological);
    await click('Поведение');
    await section('Фильтры');
    await toggle('Приоритет событий/ролей');
    expect(ids()).toEqual(['demo_7', 'demo_6', 'demo_3', 'demo_1', 'demo_5', 'demo_2', 'demo_8', 'demo_4']);
    expect(params().get('priorityMode')).toBe('true');
    await toggle('Приоритет событий/ролей');
    expect(ids()).toEqual(chronological);
  });

  it('scales emote-only messages without scaling emotes embedded in ordinary text', async () => {
    await mount('emoteSize=28&emoteOnlyScale=1&enableSpamCollapse=false');
    await change('Тестовое сообщение', 'LUL');
    await click('Enter');
    await act(async () => vi.advanceTimersByTime(32));
    await click('Поведение');
    await section('Эмоуты и бейджи');
    await change('Множитель emote-only', '2');
    const emoteOnly = preview().querySelector<HTMLElement>('.message-emote-only')!;
    expect(emoteOnly.querySelector<HTMLImageElement>('img[alt="LUL"]')!.style.height).toBe('56px');
    expect(message('demo_4').querySelector<HTMLImageElement>('img[alt="ResidentSleeper"]')!.style.height).toBe('28px');
    expect(params().get('emoteOnlyScale')).toBe('2');
  });

  it('switches templates and layout styles with a single frame and unchanged message history', async () => {
    await mount('chatFrameDecorationPreset=pearlDots');
    const before = ids();
    await click('OBS');
    await change('Шаблон', 'streamerCard');
    expect(bubble().classList.contains('message-template-streamer-card')).toBe(true);
    await change('Стиль разметки', 'inline');
    expect(message('demo_4').parentElement!.style.gap).toBe('2px');
    await change('Стиль разметки', 'bento');
    expect(message('demo_4').parentElement!.style.flexWrap).toBe('wrap');
    expect(message('demo_4').style.width).toBe('calc(50% - 4px)');
    await change('Шаблон', 'bentoPriority');
    expect(message('demo_1').style.width).toBe('100%');
    expect(message('demo_5').style.width).toBe('100%');
    expect(message('demo_4').style.width).toBe('calc(50% - 4px)');
    await change('Шаблон', 'classicBubble');
    await change('Стиль разметки', 'vertical');
    expect(message('demo_4').parentElement!.style.flexDirection).toBe('column-reverse');
    expect(ids()).toEqual(before);
    expect(preview().querySelectorAll('.chat-frame-decoration-asset')).toHaveLength(1);
    expect(params().get('layoutTemplate')).toBe('classicBubble');
    expect(params().get('layoutStyle')).toBe('vertical');
  });

  it('applies density to typography and padding and restores the original normal values', async () => {
    await mount('density=normal&fontSize=20&messagePadding=10&contrastGuard=false');
    await click('OBS');
    await change('Плотность', 'compact');
    expect(parseFloat(bubble().style.fontSize)).toBeCloseTo(15.2);
    expect(parseFloat(bubble().style.paddingTop)).toBeCloseTo(4.56);
    expect(parseFloat(bubble().style.paddingLeft)).toBeCloseTo(7.6);
    await change('Плотность', 'relaxed');
    expect(parseFloat(bubble().style.fontSize)).toBeCloseTo(23.6);
    expect(params().get('density')).toBe('relaxed');
    await change('Плотность', 'normal');
    expect(bubble().style.fontSize).toBe('20px');
    expect(bubble().style.padding).toBe('6px 10px');
  });

  it('immediately limits the paused preview and restores retained messages when the limit increases', async () => {
    await mount();
    await click('OBS');
    await change('Макс. сообщений', '3');
    expect(ids()).toEqual(['demo_8', 'demo_7', 'demo_6']);
    expect(params().get('maxMessages')).toBe('3');
    await change('Макс. сообщений', '20');
    expect(ids()).toEqual(['demo_8', 'demo_7', 'demo_6', 'demo_5', 'demo_4', 'demo_3', 'demo_2', 'demo_1']);
  });

  it('launches the edited effective configuration represented by the OBS URL, including frame border color', async () => {
    await mount();
    await click('OBS');
    await change('Шаблон', 'bentoPriority');
    await change('Плотность', 'relaxed');
    await change('Макс. сообщений', '5');
    await section('Контейнер чата');
    await change('Frame style', 'solid');
    await change('Frame border', '#123456', undefined, 'text');
    const frame = message('demo_8').parentElement!.parentElement!;
    expect(frame.style.borderColor).toBe('rgb(18, 52, 86)');
    const exported = params();
    expect(exported.get('chatFrameBorderColor')).toBe('#123456');
    await click('Open');
    expect(launched).toHaveLength(1);
    expect(launched[0]).toMatchObject({ layoutTemplate: 'bentoPriority', density: 'relaxed', maxMessages: 5, chatFrameStyle: 'solid', chatFrameBorderColor: '#123456' });
    for (const [key, value] of exported) {
      if (key === 'mode') { expect(value).toBe('overlay'); continue; }
      expect(String(launched[0][key as keyof OverlayConfig]), key).toBe(value);
    }
  });
});
