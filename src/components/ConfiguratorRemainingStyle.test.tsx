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
  window.history.replaceState({}, '', '/editor?theme=dark');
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
    .find(element => element.textContent?.trim() === text);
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

function bubble() {
  const element = container.querySelector<HTMLElement>('[data-chat-message-id="demo_4"] .message-content-layer')?.parentElement;
  if (!element) throw new Error('Missing ordinary demo message bubble');
  return element;
}

async function mount(tab: 'Стиль' | 'Ассеты', search = '?theme=dark') {
  window.history.replaceState({}, '', `/editor${search}`);
  await act(async () => root.render(<ConfiguratorV2 onLaunchOverlay={() => {}} />));
  await act(async () => button(tab).click());
}


function messageBubble(id: string) {
  return container.querySelector<HTMLElement>(`[data-chat-message-id="${id}"] .message-content-layer`)!.parentElement!;
}

function body() {
  return [...bubble().querySelectorAll<HTMLSpanElement>('.message-content-layer span')]
    .find(element => element.textContent?.startsWith('Смотрю') && element.style.fontStyle === 'normal')!;
}

async function rerender() {
  await act(async () => root.render(<ConfiguratorV2 onLaunchOverlay={() => {}} />));
}

describe('remaining ordinary style editor workflows', () => {
  it('keeps a chosen background color and opacity when switching from solid to hidden and back', async () => {
    await mount('Стиль');
    await color('Цвет фона', '#123456');
    await range('Прозрачность', '65');
    expect(bubble().style.background).toBe('rgba(18, 52, 86, 0.65)');
    await select('Тип фона', 'none');
    expect(bubble().style.background).toBe('transparent');
    await select('Тип фона', 'solid');
    await rerender();
    expect(bubble().style.background).toBe('rgba(18, 52, 86, 0.65)');
    expect(settings().get('messageBg')).toBe('#123456');
    expect(settings().get('messageBgOpacity')).toBe('65');
  });

  it.each([
    ['Blur', '14', 'backdropBlur', 'backdropFilter', 'blur(14px)'],
    ['Скругление', '23', 'messageBorderRadius', 'borderRadius', '23px'],
    ['Отступы', '20', 'messagePadding', 'padding', '12px 20px'],
  ])('applies %s without changing the other bubble geometry', async (label, value, key, property, expected) => {
    await mount('Стиль');
    const originalBackground = bubble().style.background;
    await range(label, value);
    await rerender();
    expect(bubble().style[property as 'padding']).toBe(expected);
    expect(bubble().style.background).toBe(originalBackground);
    expect(settings().get(key)).toBe(value);
  });

  it('changes spacing between messages without adding padding inside them', async () => {
    await mount('Стиль');
    const padding = bubble().style.padding;
    await range('Расстояние', '19');
    const message = container.querySelector<HTMLElement>('[data-chat-message-id="demo_4"]')!;
    expect(message.parentElement!.style.gap).toBe('19px');
    expect(bubble().style.padding).toBe(padding);
    expect(settings().get('messageGap')).toBe('19');
  });

  it('constrains the message width independently of the canvas and removes the constraint at 100%', async () => {
    await mount('Стиль');
    await range('Макс. ширина', '67');
    expect(container.querySelector<HTMLElement>('[data-chat-message-id="demo_4"]')!.style.maxWidth).toBe('67%');
    expect(settings().get('maxMessageWidth')).toBe('67');
    await range('Макс. ширина', '100');
    expect(container.querySelector<HTMLElement>('[data-chat-message-id="demo_4"]')!.style.maxWidth).toBe('');
  });

  it('restores a deep bubble shadow after temporarily hiding the background', async () => {
    await mount('Стиль');
    await select('Тень пузыря', 'deep');
    expect(bubble().style.boxShadow).toContain('0 12px 32px');
    await select('Тип фона', 'none');
    expect(bubble().style.boxShadow).toBe('');
    await select('Тип фона', 'solid');
    expect(bubble().style.boxShadow).toContain('0 12px 32px');
    expect(settings().get('messageShadow')).toBe('deep');
  });

  it('suspends noise and pattern layers while the bubble is transparent, preserving their settings', async () => {
    await mount('Стиль');
    await toggle('Зернистая текстура');
    await select('Паттерн', 'scanlines');
    expect(bubble().classList.contains('message-background-noise')).toBe(true);
    expect(bubble().classList.contains('message-pattern-scanlines')).toBe(true);
    await select('Тип фона', 'none');
    expect(bubble().classList.contains('message-background-noise')).toBe(false);
    expect(bubble().classList.contains('message-pattern-scanlines')).toBe(false);
    await select('Тип фона', 'solid');
    expect(bubble().classList.contains('message-background-noise')).toBe(true);
    expect(bubble().classList.contains('message-pattern-scanlines')).toBe(true);
    expect(settings().get('messageBackgroundNoise')).toBe('true');
    expect(settings().get('messagePattern')).toBe('scanlines');
  });

  it('moves the nickname onto its own line without changing body text or nickname tracking', async () => {
    await mount('Стиль');
    await openSection('Текст и ник');
    await range('Трекинг имени', '2.3');
    await toggle('Имя на отдельной строке');
    const name = () => bubble().querySelector<HTMLElement>('.chat-username-token')!;
    expect(name().parentElement!.tagName).toBe('DIV');
    expect(name().parentElement!.textContent).toBe('CoolChatter');
    expect(name().style.letterSpacing).toBe('2.3px');
    expect(body().textContent).toContain('Смотрю уже 3 часа');
    await toggle('Имя на отдельной строке');
    expect(name().parentElement!.classList.contains('message-content-layer')).toBe(true);
    expect(name().style.letterSpacing).toBe('2.3px');
    expect(settings().get('usernameOnSeparateLine')).toBe('false');
    expect(settings().get('usernameLetterSpacing')).toBe('2.3');
  });

  it('keeps body opacity while enabling and then removing a line limit', async () => {
    await mount('Стиль');
    await openSection('Текст и ник');
    await range('Макс. строк', '2');
    await range('Прозрачность текста', '55');
    expect(body().style.getPropertyValue('-webkit-line-clamp')).toBe('2');
    expect(body().style.overflow).toBe('hidden');
    expect(body().style.opacity).toBe('0.55');
    expect(bubble().querySelector<HTMLElement>('.chat-username-token')!.style.opacity).toBe('');
    await range('Макс. строк', '0');
    expect(body().style.getPropertyValue('-webkit-line-clamp')).toBe('');
    expect(body().style.overflow).toBe('');
    expect(body().style.opacity).toBe('0.55');
    expect(settings().get('messageMaxLines')).toBe('0');
    expect(settings().get('messageTextOpacity')).toBe('55');
  });

  it('emphasizes the first body word and removes emphasis without changing the nickname', async () => {
    await mount('Стиль');
    await openSection('Текст и ник');
    await select('Акцент текста', 'firstWord');
    expect(body().querySelector<HTMLElement>('span[style*="font-weight: 800"]')?.textContent).toBe('Смотрю');
    expect(bubble().querySelector<HTMLElement>('.chat-username-token')!.style.fontWeight).toBe('700');
    expect(settings().get('bodyEmphasis')).toBe('firstWord');
    await select('Акцент текста', 'none');
    expect(body().querySelector<HTMLElement>('span[style*="font-weight: 800"]')).toBeNull();
    expect(body().textContent).toContain('Смотрю уже 3 часа');
  });

  it('uses the edited second nickname color when a nickname gradient is reenabled', async () => {
    await mount('Стиль');
    await openSection('Текст и ник');
    await toggle('Градиент для ников');
    await openSection('Цвета');
    await color('Второй цвет имени', '#123456');
    const name = () => bubble().querySelector<HTMLElement>('.chat-username-token')!;
    expect(name().style.background).toContain('#123456');
    await toggle('Градиент для ников');
    expect(name().style.background).toBe('');
    await toggle('Градиент для ников');
    expect(name().style.background).toContain('#123456');
    expect(settings().get('nicknameGradient')).toBe('true');
    expect(settings().get('usernameGradientEnd')).toBe('#123456');
  });

  it('scales text glow and remembers its strength while the shadow is disabled', async () => {
    await mount('Стиль');
    await openSection('Цвета');
    await select('Тень текста', 'glow');
    await range('Интенсивность', '3');
    expect(bubble().style.textShadow).toContain('0 0 12px');
    expect(bubble().style.textShadow).toContain('0 0 30px');
    await select('Тень текста', 'none');
    expect(bubble().style.textShadow).toBe('none');
    await select('Тень текста', 'glow');
    expect(bubble().style.textShadow).toContain('0 0 30px');
    expect(settings().get('textGlowIntensity')).toBe('3');
  });

  it('switches accent ownership to the nickname and toggles its independent corner ornament', async () => {
    await mount('Стиль');
    await openSection('Рамки');
    await select('Источник акцента', 'username');
    await toggle('Уголок-акцент');
    expect(bubble().style.getPropertyValue('--message-accent-color')).toBe('#1E90FF');
    expect(bubble().classList.contains('message-accent-username')).toBe(true);
    expect(bubble().classList.contains('message-corner-accent')).toBe(true);
    await toggle('Уголок-акцент');
    expect(bubble().classList.contains('message-corner-accent')).toBe(false);
    expect(bubble().classList.contains('message-accent-username')).toBe(true);
    expect(settings().get('accentColorSource')).toBe('username');
    expect(settings().get('cornerAccent')).toBe('false');
  });

  it('highlights subscribers independently and remembers their color when disabled', async () => {
    await mount('Стиль', '?theme=dark&enableSubStyles=false&highlightSubs=false');
    await openSection('Подсветка ролей');
    await toggle('Подсветка подписчиков');
    await color('Фон подписчика', '#123456');
    expect(messageBubble('demo_3').style.background).toBe('rgba(18, 52, 86, 0.9)');
    expect(bubble().style.background).toBe('rgba(14, 14, 16, 0.9)');
    await toggle('Подсветка подписчиков');
    expect(messageBubble('demo_3').style.background).toBe('rgba(14, 14, 16, 0.9)');
    expect(settings().get('subHighlightColor')).toBe('#123456');
    expect(settings().get('highlightSubs')).toBe('false');
  });

  it('turns off role styling from the role intensity selector without erasing moderator preferences', async () => {
    await mount('Стиль', '?theme=dark&enableModStyles=true');
    await openSection('Подсветка ролей');
    expect(container.querySelector('[data-chat-message-id="demo_2"] .mod-card')).not.toBeNull();
    await select('Интенсивность ролей', 'off');
    expect(settings().get('roleStyleIntensity')).toBe('off');
    expect(container.querySelector('[data-chat-message-id="demo_2"] .mod-card')).toBeNull();
    expect(settings().get('enableModStyles')).toBe('true');
    await select('Интенсивность ролей', 'medium');
    expect(container.querySelector('[data-chat-message-id="demo_2"] .mod-card')).not.toBeNull();
  });
});


describe('theme, scene and remaining role workflows', () => {
  it('applies ordinary themes to the preview while preserving the channel and canvas', async () => {
    await mount('Стиль', '?theme=dark&channel=my_channel&previewCanvasWidth=680');
    const theme = await openSection('Тема');
    await act(async () => button('Light', theme).click());
    expect(bubble().style.background).toBe('rgba(255, 255, 255, 0.9)');
    expect(bubble().style.color).toBe('rgb(26, 26, 26)');
    expect(settings().get('theme')).toBe('light');
    await act(async () => button('Retro', theme).click());
    expect(bubble().style.background).toBe('rgba(0, 17, 0, 0.95)');
    expect(bubble().style.color).toBe('rgb(51, 255, 51)');
    expect(bubble().style.fontFamily).toBe('"Courier New"');
    expect(settings().get('channel')).toBe('my_channel');
    expect(settings().get('previewCanvasWidth')).toBe('680');
  });

  it('changes scene layout and canvas while retaining the chosen theme colors', async () => {
    await mount('Стиль', '?theme=dark&messageBg=%23123456');
    await act(async () => button('Старт').click());
    const scene = await openSection('Сцена');
    await act(async () => button('Chatting', scene).click());
    expect(bubble().classList.contains('message-template-streamer-card')).toBe(true);
    expect(settings().get('previewCanvasWidth')).toBe('430');
    expect(settings().get('previewCanvasHeight')).toBe('720');
    await act(async () => button('Ticker', scene).click());
    expect(bubble().classList.contains('message-template-compact-line')).toBe(true);
    expect(settings().get('layoutStyle')).toBe('inline');
    expect(settings().get('previewCanvasWidth')).toBe('760');
    expect(settings().get('previewCanvasHeight')).toBe('180');
    expect(settings().get('theme')).toBe('dark');
    expect(bubble().style.background).toBe('rgba(18, 52, 86, 0.9)');
  });

  it('rotates SMS bubbles only while message tilt is enabled', async () => {
    await mount('Стиль', '?theme=dark&layoutTemplate=smsBubble&enableMessageTilt=false');
    const sms = () => container.querySelector<HTMLElement>('[data-chat-message-id="demo_4"] .sms-bubble-shape')!;
    expect(sms().style.transform).toBe('');
    await toggle('Наклон сообщений');
    expect(sms().style.transform).toMatch(/^rotate\(-?2\.4deg\)$/u);
    expect(settings().get('enableMessageTilt')).toBe('true');
    await toggle('Наклон сообщений');
    expect(sms().style.transform).toBe('');
    expect(settings().get('layoutTemplate')).toBe('smsBubble');
  });

  it('applies and removes VIP background highlighting on a simulated VIP message', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.36);
    await mount('Стиль', '?theme=dark&highlightVips=false');
    await act(async () => vi.advanceTimersByTime(2500));
    const vip = () => [...container.querySelectorAll<HTMLElement>('.chat-username-token')]
      .find(element => element.textContent === 'VIPRegular')!.closest<HTMLElement>('.message-content-layer')!.parentElement!;
    expect(vip().style.background).toBe('rgba(14, 14, 16, 0.9)');
    await openSection('Подсветка ролей');
    await toggle('Подсветка VIP');
    await color('Фон VIP', '#123456');
    expect(vip().style.background).toBe('rgba(18, 52, 86, 0.9)');
    expect(bubble().style.background).toBe('rgba(14, 14, 16, 0.9)');
    await toggle('Подсветка VIP');
    expect(vip().style.background).toBe('rgba(14, 14, 16, 0.9)');
    expect(settings().get('vipHighlightColor')).toBe('#123456');
    expect(settings().get('highlightVips')).toBe('false');
  });
});
