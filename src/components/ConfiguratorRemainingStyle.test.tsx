// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfiguratorV2 } from './ConfiguratorV2';

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  window.localStorage.clear();
  window.history.replaceState({}, '', '/editor');
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  window.localStorage.clear();
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function button(text: string, scope: ParentNode = container) {
  const found = [...scope.querySelectorAll<HTMLButtonElement>('button')]
    .find(element => (element.getAttribute('aria-label') ?? element.textContent?.trim()) === text);
  if (!found) throw new Error(`Missing button ${text}`);
  return found;
}

function section(title: string) {
  const found = [...container.querySelectorAll<HTMLButtonElement>('button[aria-expanded]')]
    .find(element => element.firstElementChild?.textContent === title);
  if (!found) throw new Error(`Missing section ${title}`);
  return found;
}

async function openSection(title: string) {
  const heading = section(title);
  if (heading.getAttribute('aria-expanded') === 'false') await act(async () => heading.click());
  return heading.parentElement!;
}

function control<T extends HTMLElement>(label: string, selector: string, scope: ParentNode = container): T {
  const found = [...scope.querySelectorAll<T>(`${selector}[aria-labelledby]`)].find(element => {
    const labelElement = document.getElementById(element.getAttribute('aria-labelledby')!);
    return labelElement?.childNodes[0]?.textContent === label;
  });
  if (!found) throw new Error(`Missing ${selector} labeled ${label}`);
  return found;
}

async function input(element: HTMLInputElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(element, value);
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

async function select(label: string, value: string, scope?: ParentNode) {
  const element = control<HTMLSelectElement>(label, 'select', scope);
  await act(async () => {
    element.value = value;
    element.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

async function range(label: string, value: string, scope?: ParentNode) {
  const element = control<HTMLInputElement>(label, 'input[type="range"]', scope);
  await input(element, value);
  await act(async () => element.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: 'ArrowRight' })));
}

async function color(label: string, value: string) {
  const element = control<HTMLInputElement>(label, 'input[type="text"]');
  await input(element, value);
  await act(async () => element.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Enter' })));
}

async function toggle(label: string) {
  const element = container.querySelector<HTMLButtonElement>(`[role="switch"][aria-label="${label}"]`);
  if (!element) throw new Error(`Missing switch ${label}`);
  await act(async () => element.click());
}

function settings() {
  return new URL(container.querySelector<HTMLInputElement>('[aria-label="URL для OBS Browser Source"]')!.value).searchParams;
}

function row(name = 'q03b5q') {
  const token = [...container.querySelectorAll('.chat-username-token')].find(node => node.textContent === name);
  if (!token) throw new Error(`Missing chat message from ${name}`);
  return token.closest<HTMLElement>('.cat-row')!;
}
function bubble(name?: string) { return row(name).querySelector<HTMLElement>('.cat-speech')!; }
async function click(text: string) { await act(async () => button(text).click()); }
async function eventMessage(label: string) {
  await click('Тестовые события');
  await click(label);
}

async function mount(tab: string, search = '') {
  window.history.replaceState({}, '', `/editor${search}`);
  await act(async () => root.render(<ConfiguratorV2 onLaunchOverlay={() => {}} />));
  await click(tab);
}


function name() { return row().querySelector<HTMLElement>('.chat-username-token')!; }
function body() { return bubble().querySelector<HTMLElement>('.message-content-layer > span')!; }

async function rerender() {
  await act(async () => root.render(<ConfiguratorV2 onLaunchOverlay={() => {}} />));
}

describe('cat bubble styling', () => {
  it('recolors both moderator bubbles from the palette without changing the streamer', async () => {
    await mount('Цвета');
    await eventMessage('Модератор');
    await color('Фон модератора', '#123456');
    const moderator = row('Moderator');
    expect(bubble('Moderator').style.background).toBe('rgba(18, 52, 86, 0.58)');
    expect(moderator.querySelector<HTMLElement>('.cat-name')!.style.background).toBe('rgba(18, 52, 86, 0.56)');
    expect(moderator.style.getPropertyValue('--cat-fill')).toBe('rgba(18,52,86,0.58)');
    expect(bubble('AoiHinodeVT').style.background).toBe('rgba(255, 104, 46, 0.58)');
    await color('Фон стримера', '#334455');
    expect(bubble('AoiHinodeVT').style.background).toBe('rgba(51, 68, 85, 0.58)');
    await click('Чат');
    await openSection('Подсветка ролей');
    await color('Фон модератора', '#abcdef');
    expect(bubble('Moderator').style.background).toBe('rgba(171, 205, 239, 0.58)');
    await toggle('Подсветка модераторов');
    expect(bubble('Moderator').style.background).toBe(bubble().style.background);
    await toggle('Подсветка модераторов');
    expect(bubble('Moderator').style.background).toBe('rgba(171, 205, 239, 0.58)');
    expect(settings().get('modHighlightColor')).toBe('#abcdef');
    await color('Фон модератора', '#001f0d');
    await toggle('Подсветка модераторов');
    await toggle('Подсветка модераторов');
    expect(settings().get('modHighlightColor')).toBe('#001f0d');
  });

  it('uses the edited name and text colors even on accented roles', async () => {
    await mount('Цвета', '?usernameColor=twitch');
    await eventMessage('Модератор');
    await color('Цвет имени', '#2266aa');
    await color('Цвет текста', '#445566');
    for (const author of ['Moderator', 'AoiHinodeVT', 'q03b5q']) {
      expect(row(author).querySelector<HTMLElement>('.chat-username-token')!.style.color).toBe('rgb(34, 102, 170)');
      expect(bubble(author).querySelector<HTMLElement>('.message-content-layer > span')!.style.color).toBe('rgb(68, 85, 102)');
    }
    expect(settings().get('usernameColor')).toBe('custom');
    await color('Второй цвет имени', '#123456');
    expect(row('AoiHinodeVT').querySelector<HTMLElement>('.chat-username-token')!.style.backgroundImage).toContain('#123456');
  });

  it('activates a disabled role with a color edit and offers a matching sample', async () => {
    await mount('Цвета', '?roleStyleIntensity=off&highlightVips=0');
    await color('Фон VIP', '#ff2200');
    expect(settings().get('highlightVips')).toBe('true');
    expect(settings().get('roleStyleIntensity')).toBe('medium');
    await click('Пример: VIP');
    expect(bubble('VIP').style.background).toBe('rgba(255, 34, 0, 0.58)');
    expect(button('Старт')).toBeTruthy();
    await click('Живой');
    expect(() => button('Пример: VIP')).toThrow();
  });

  it('keeps a chosen background color and opacity when switching from solid to hidden and back', async () => {
    await mount('Вид');
    await color('Фон сообщения', '#123456');
    await range('Непрозрачность облачка сообщения', '65');
    expect(bubble().style.background).toBe('rgba(18, 52, 86, 0.65)');
    await click('Вид');
    await openSection('Форма и заливка');
    await select('Тип фона', 'none');
    expect(bubble().style.background).toBe('transparent');
    await select('Тип фона', 'solid');
    await rerender();
    expect(bubble().style.background).toBe('rgba(18, 52, 86, 0.65)');
    expect(settings().get('messageBg')).toBe('#123456');
    expect(settings().get('messageBgOpacity')).toBe('65');
  });

  it.each([
    ['Размытие', '14', 'backdropBlur', 'backdropFilter', 'blur(14px)'],
    ['Скругление', '23', 'messageBorderRadius', 'borderRadius', '23px'],
    ['Отступы', '20', 'messagePadding', 'padding', 'calc(var(--cat-unit) * 12) min(9.2cqw, calc(var(--cat-unit) * 36))'],
  ])('applies %s without changing the other bubble geometry', async (label, value, key, property, expected) => {
    await mount('Вид');
    await openSection('Форма и заливка');
    const originalBackground = bubble().style.background;
    await range(label, value);
    await rerender();
    expect(bubble().style[property as 'padding']).toBe(expected);
    expect(bubble().style.background).toBe(originalBackground);
    expect(settings().get(key)).toBe(value);
  });

  it('changes spacing between messages without adding padding inside them', async () => {
    await mount('Чат');
    const padding = bubble().style.padding;
    await range('Расстояние', '19');
    const message = row().closest<HTMLElement>('[data-chat-message-id]')!;
    expect(message.parentElement!.style.gap).toBe('calc(var(--cat-unit) * 19)');
    expect(bubble().style.padding).toBe(padding);
    expect(settings().get('messageGap')).toBe('19');
  });

  it('constrains the message width independently of the canvas and removes the constraint at 100%', async () => {
    await mount('Чат');
    await range('Макс. ширина', '67');
    expect(row().closest<HTMLElement>('[data-chat-message-id]')!.style.maxWidth).toBe('67%');
    expect(settings().get('maxMessageWidth')).toBe('67');
    await range('Макс. ширина', '100');
    expect(row().closest<HTMLElement>('[data-chat-message-id]')!.style.maxWidth).toBe('100%');
  });

  it('restores a deep bubble shadow after temporarily hiding the background', async () => {
    await mount('Эффекты');
    await select('Тень пузыря', 'deep');
    expect(bubble().style.boxShadow).toContain('0 12px 32px');
    await click('Вид');
    await openSection('Форма и заливка');
    await select('Тип фона', 'none');
    expect(bubble().style.boxShadow).toBe('');
    await select('Тип фона', 'solid');
    expect(bubble().style.boxShadow).toContain('0 12px 32px');
    expect(settings().get('messageShadow')).toBe('deep');
  });

  it('suspends noise and pattern layers while the bubble is transparent, preserving their settings', async () => {
    await mount('Эффекты');
    await toggle('Зернистая текстура');
    await select('Узор', 'scanlines');
    expect(bubble().classList.contains('message-background-noise')).toBe(true);
    expect(bubble().classList.contains('message-pattern-scanlines')).toBe(true);
    await click('Вид');
    await openSection('Форма и заливка');
    await select('Тип фона', 'none');
    expect(bubble().classList.contains('message-background-noise')).toBe(false);
    expect(bubble().classList.contains('message-pattern-scanlines')).toBe(false);
    await select('Тип фона', 'solid');
    expect(bubble().classList.contains('message-background-noise')).toBe(true);
    expect(bubble().classList.contains('message-pattern-scanlines')).toBe(true);
    expect(settings().get('messageBackgroundNoise')).toBe('true');
    expect(settings().get('messagePattern')).toBe('scanlines');
  });

  it('keeps the nickname in a separate bubble with independent tracking', async () => {
    await mount('Текст');
    await range('Трекинг имени', '2.3');
    expect(name().parentElement!.classList.contains('cat-name')).toBe(true);
    expect(name().parentElement!.textContent).toBe('q03b5q');
    expect(name().style.letterSpacing).toBe('2.3px');
    expect(body().textContent).toBe('+250 бб');
    expect(bubble().style.letterSpacing).toBe('0px');
    expect(settings().get('usernameLetterSpacing')).toBe('2.3');
  });

  it('keeps body opacity while enabling and then removing a line limit', async () => {
    await mount('Текст');
    await range('Макс. строк', '2');
    await click('Эффекты');
    await range('Непрозрачность текста', '55');
    expect(body().style.getPropertyValue('-webkit-line-clamp')).toBe('2');
    expect(body().style.overflow).toBe('hidden');
    expect(body().style.opacity).toBe('0.55');
    expect(name().style.opacity).toBe('');
    await click('Текст');
    await range('Макс. строк', '0');
    expect(body().style.getPropertyValue('-webkit-line-clamp')).toBe('');
    expect(body().style.overflow).toBe('');
    expect(body().style.opacity).toBe('0.55');
    expect(settings().get('messageMaxLines')).toBe('0');
    expect(settings().get('messageTextOpacity')).toBe('55');
  });

  it('emphasizes the first body word and removes emphasis without changing the nickname', async () => {
    await mount('Текст');
    await select('Акцент текста', 'firstWord');
    expect(body().querySelector<HTMLElement>('span[style*="font-weight: 800"]')?.textContent).toBe('+250');
    expect(name().style.fontWeight).toBe('700');
    expect(settings().get('bodyEmphasis')).toBe('firstWord');
    await select('Акцент текста', 'none');
    expect(body().querySelector<HTMLElement>('span[style*="font-weight: 800"]')).toBeNull();
    expect(body().textContent).toBe('+250 бб');
  });

  it('uses the edited second nickname color when a nickname gradient is reenabled', async () => {
    await mount('Эффекты');
    await toggle('Градиент имени');
    await color('Второй цвет имени', '#123456');
    expect(name().style.background).toContain('#123456');
    await toggle('Градиент имени');
    expect(name().style.background).toBe('');
    await toggle('Градиент имени');
    expect(name().style.background).toContain('#123456');
    expect(settings().get('nicknameGradient')).toBe('true');
    expect(settings().get('usernameGradientEnd')).toBe('#123456');
  });

  it('scales text glow and remembers its strength while the shadow is disabled', async () => {
    await mount('Эффекты');
    await select('Тень текста', 'glow');
    await range('Сила свечения', '3');
    expect(bubble().style.textShadow).toContain('0 0 12px');
    expect(bubble().style.textShadow).toContain('0 0 30px');
    await select('Тень текста', 'none');
    expect(bubble().style.textShadow).toBe('none');
    await select('Тень текста', 'glow');
    expect(bubble().style.textShadow).toContain('0 0 30px');
    expect(settings().get('textGlowIntensity')).toBe('3');
  });

  it('switches accent ownership to the nickname and toggles its independent corner ornament', async () => {
    await mount('Вид');
    await openSection('Рамки');
    await select('Источник акцента', 'username');
    await toggle('Уголок-акцент');
    expect(bubble().style.getPropertyValue('--message-accent-color')).toBe('#201e36');
    expect(bubble().classList.contains('message-accent-username')).toBe(true);
    expect(bubble().classList.contains('message-corner-accent')).toBe(true);
    await toggle('Уголок-акцент');
    expect(bubble().classList.contains('message-corner-accent')).toBe(false);
    expect(bubble().classList.contains('message-accent-username')).toBe(true);
    expect(settings().get('accentColorSource')).toBe('username');
    expect(settings().get('cornerAccent')).toBe('false');
  });

  it('highlights subscribers independently and remembers their color when disabled', async () => {
    await mount('Чат', '?layoutTemplate=catBubble&enableSubStyles=false&highlightSubs=false');
    await eventMessage('Подписка');
    await openSection('Подсветка ролей');
    await toggle('Подсветка подписчиков');
    await color('Фон подписчика', '#123456');
    expect(bubble('NewSubscriber').style.background).toBe('rgba(18, 52, 86, 0.58)');
    expect(bubble().style.background).toBe('rgba(237, 241, 255, 0.58)');
    await toggle('Подсветка подписчиков');
    expect(bubble('NewSubscriber').style.background).toBe('rgba(237, 241, 255, 0.58)');
    expect(settings().get('subHighlightColor')).toBe('#123456');
    expect(settings().get('highlightSubs')).toBe('false');
  });

  it('turns off role styling from the role intensity selector without erasing moderator preferences', async () => {
    await mount('Чат', '?layoutTemplate=catBubble&enableModStyles=true');
    await eventMessage('Модератор');
    await openSection('Подсветка ролей');
    expect(bubble('Moderator').style.background).toBe('rgba(255, 104, 46, 0.58)');
    await select('Интенсивность ролей', 'off');
    expect(settings().get('roleStyleIntensity')).toBe('off');
    expect(bubble('Moderator').style.background).toBe(bubble().style.background);
    expect(settings().get('enableModStyles')).toBe('true');
    await select('Интенсивность ролей', 'medium');
    expect(bubble('Moderator').style.background).toBe('rgba(255, 104, 46, 0.58)');
  });
});


describe('cat layout and roles', () => {
  it('preserves custom colors and canvas through a Kiku scene change and shares the edited channel', async () => {
    await mount('Холст', '?channel=my_channel&messageBg=%23123456');
    await range('Ширина', '680');
    await range('Высота', '720');
    await click('Kiku');
    await click('Комната');
    expect(settings().get('previewCanvasWidth')).toBe('1920');
    const field = container.querySelector<HTMLInputElement>('[aria-label="Twitch канал"]')!;
    expect(field.value).toBe('my_channel');
    await input(field, 'Another_Channel');
    await click('Котики');
    expect(settings().get('channel')).toBe('another_channel');
    expect(settings().get('previewCanvasWidth')).toBe('680');
    expect(settings().get('previewCanvasHeight')).toBe('720');
    expect(bubble().style.background).toBe('rgba(18, 52, 86, 0.58)');
  });

  it('tilts both bubbles independently of floating and blinking', async () => {
    await mount('Вид', '?enableMessageTilt=false');
    expect(row().dataset.tilt).toBe('false');
    await toggle('Наклон облачков');
    expect(row().dataset.tilt).toBe('true');
    expect(settings().get('enableMessageTilt')).toBe('true');
    await toggle('Покачивание и моргание');
    expect(row().dataset.floating).toBe('false');
    expect(row().dataset.tilt).toBe('true');
    await toggle('Наклон облачков');
    expect(row().dataset.tilt).toBe('false');
    expect(settings().get('layoutTemplate')).toBe('catBubble');
  });

  it('applies and removes VIP background highlighting on a simulated VIP message', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.36);
    await mount('Чат', '?highlightVips=false');
    await act(async () => vi.advanceTimersByTime(6500));
    const vip = () => bubble('VIPRegular');
    expect(vip().style.background).toBe('rgba(237, 241, 255, 0.58)');
    await openSection('Подсветка ролей');
    await toggle('Подсветка VIP');
    await color('Фон VIP', '#123456');
    expect(vip().style.background).toBe('rgba(18, 52, 86, 0.58)');
    expect(bubble().style.background).toBe('rgba(237, 241, 255, 0.58)');
    await toggle('Подсветка VIP');
    expect(vip().style.background).toBe('rgba(237, 241, 255, 0.58)');
    expect(settings().get('vipHighlightColor')).toBe('#123456');
    expect(settings().get('highlightVips')).toBe('false');
  });
});
