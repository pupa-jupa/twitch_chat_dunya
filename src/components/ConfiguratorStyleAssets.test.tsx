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

async function input(element: HTMLInputElement, value: string, inputType?: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(element, value);
    element.dispatchEvent(new InputEvent('input', { bubbles: true, inputType }));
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

async function upload(label: string, contents: string) {
  const element = control<HTMLInputElement>(label, 'input[type="file"]');
  const file = new File([contents], 'skin.png', { type: 'image/png' });
  Object.defineProperty(element, 'files', { configurable: true, value: [file] });
  await act(async () => element.dispatchEvent(new Event('change', { bubbles: true })));
}

function controlledFileReaders() {
  // This suite controls stale read delivery. Native decode success/failure has a separate browser oracle.
  vi.stubGlobal('Image', class {
    onload: (() => void) | null = null;
    set src(_value: string) { queueMicrotask(() => this.onload?.()); }
    removeAttribute() {}
  });
  const readers: Array<{ result: string; onload: (() => void) | null }> = [];
  vi.stubGlobal('FileReader', class {
    result = '';
    readyState = 0;
    onload: (() => void) | null = null;
    onloadend: (() => void) | null = null;
    constructor() { readers.push(this); }
    readAsDataURL(_file: Blob) { this.readyState = 1; }
    abort() { this.readyState = 2; this.onloadend?.(); }
  });
  return readers;
}

describe('ordinary editor style workflows', () => {
  it('applies a vibe pack and then a message preset to the actual preview and OBS settings', async () => {
    await mount('Стиль');
    await act(async () => button('Cafe').click());
    expect(settings().get('stylePack')).toBe('cozyCafe');
    expect(bubble().style.fontFamily).toBe('Nunito');
    expect(bubble().style.background).toBe('rgba(42, 32, 38, 0.88)');
    expect(bubble().style.borderRadius).toBe('18px');
    await act(async () => button('Ink').click());
    expect(settings().get('messageStylePreset')).toBe('minimalInk');
    expect(bubble().style.background).toBe('transparent');
    expect(bubble().style.borderRadius).toBe('0');
    expect(bubble().style.fontFamily).toBe('Nunito');
  });

  it('shows gradient controls only for gradients and applies animation duration to the preview', async () => {
    await mount('Стиль');
    expect(() => control('Градиент: начало', 'input[type="text"]')).toThrow();
    await select('Тип фона', 'gradient');
    await color('Градиент: начало', '#112233');
    await color('Градиент: конец', '#445566');
    await range('Угол градиента', '220');
    await toggle('Анимировать градиент');
    await range('Длительность цикла', '18');
    expect(bubble().style.background).toContain('linear-gradient(220deg');
    expect(bubble().style.background.replace(/ /gu, '')).toContain('rgba(17,34,51,0.9)');
    expect(bubble().classList.contains('message-gradient-animated')).toBe(true);
    expect(bubble().style.getPropertyValue('--message-gradient-duration')).toBe('18s');
    await select('Тип фона', 'none');
    expect(() => control('Длительность цикла', 'input')).toThrow();
    expect(() => control('Градиент: начало', 'input')).toThrow();
    expect(bubble().style.background).toBe('transparent');
    expect(bubble().classList.contains('message-gradient-animated')).toBe(false);
    expect(settings().get('messageGradientAngle')).toBe('220');
  });

  it('applies body typography independently from username typography and capsule controls', async () => {
    await mount('Стиль');
    await openSection('Текст и ник');
    await select('Шрифт', 'Georgia');
    await range('Размер', '28');
    await select('Жирность', '500');
    await range('Межстрочный интервал', '1.8');
    await range('Межбуквенный интервал', '2.5');
    await act(async () => button('Center').click());
    await range('Размер имени', '31');
    await select('Регистр имени', 'uppercase');
    await select('Жирность имени', '900');
    await toggle('Имя в капсуле');
    await color('Фон капсулы', '#123456');
    await range('Прозрачность капсулы', '60');
    const name = bubble().querySelector<HTMLElement>('.chat-username-token')!;
    expect(bubble().style.fontFamily).toBe('Georgia');
    expect(bubble().style.fontSize).toBe('28px');
    expect(bubble().style.fontWeight).toBe('500');
    expect(bubble().style.lineHeight).toBe('1.8');
    expect(bubble().style.letterSpacing).toBe('2.5px');
    expect(bubble().style.textAlign).toBe('center');
    expect(name.style.fontSize).toBe('31px');
    expect(name.style.fontWeight).toBe('900');
    expect(name.style.textTransform).toBe('uppercase');
    expect(name.style.backgroundColor).toBe('rgba(18, 52, 86, 0.6)');
    await toggle('Имя в капсуле');
    expect(name.style.backgroundColor).toBe('');
    expect(() => control('Фон капсулы', 'input')).toThrow();
    expect(settings().get('usernamePill')).toBe('false');
  });

  it('updates custom name color, glow and text stroke through their conditional controls', async () => {
    await mount('Стиль');
    await openSection('Цвета');
    await select('Цвет имён', 'custom');
    await color('Свой цвет имён', '#123456');
    await select('Коррекция имени', 'none');
    await color('Цвет текста', '#abcdef');
    await select('Тень текста', 'glow');
    await color('Цвет свечения', '#fedcba');
    await range('Обводка текста', '1.5');
    await color('Цвет обводки', '#654321');
    expect(bubble().style.color).toBe('rgb(171, 205, 239)');
    expect(bubble().querySelector<HTMLElement>('.chat-username-token')!.style.color).toBe('rgb(18, 52, 86)');
    expect(bubble().style.textShadow).toContain('#fedcba');
    expect(settings().get('messageTextStrokeWidth')).toBe('1.5');
    expect(settings().get('messageTextStrokeColor')).toBe('#654321');
    await select('Тень текста', 'none');
    await range('Обводка текста', '0');
    expect(() => control('Цвет свечения', 'input')).toThrow();
    expect(() => control('Цвет обводки', 'input')).toThrow();
    expect(bubble().style.textShadow).toBe('none');
  });

  it('applies a full border and then a left accent without losing the chosen border color', async () => {
    await mount('Стиль');
    await openSection('Рамки');
    await range('Толщина рамки', '5');
    await color('Цвет рамки', '#123456');
    expect(bubble().style.borderTopWidth).toBe('5px');
    expect(bubble().style.borderTopColor).toBe('rgb(18, 52, 86)');
    await toggle('Акцент-рамка слева');
    expect(bubble().style.borderLeftWidth).toBe('5px');
    expect(bubble().style.borderLeftColor).toBe('rgb(18, 52, 86)');
    expect(bubble().style.borderTopStyle).toBe('');
    await select('Тип акцента', 'corner');
    await toggle('Подчёркивать имя');
    expect(bubble().classList.contains('message-accent-corner')).toBe(true);
    expect(bubble().classList.contains('message-underline-username')).toBe(true);
    expect(settings().get('messageBorderLeft')).toBe('true');
  });

  it('applies moderator highlighting and removes its background when switched off', async () => {
    await mount('Стиль', '?theme=dark&enableModStyles=false');
    await openSection('Подсветка ролей');
    await toggle('Подсветка модераторов');
    await color('Фон модератора', '#123456');
    const moderator = container.querySelector<HTMLElement>('[data-chat-message-id="demo_2"] .message-content-layer')!.parentElement!;
    expect(moderator.style.background).toBe('rgba(18, 52, 86, 0.9)');
    expect(bubble().style.background).toBe('rgba(14, 14, 16, 0.9)');
    await toggle('Подсветка модераторов');
    expect(moderator.style.background).toBe('rgba(14, 14, 16, 0.9)');
    expect(() => control('Фон модератора', 'input')).toThrow();
    expect(settings().get('highlightMods')).toBe('false');
  });
});

describe('ordinary editor asset workflows', () => {
  it('applies and removes a coordinated asset pack in the actual preview', async () => {
    await mount('Ассеты');
    await act(async () => button('Cozy').click());
    expect(settings().get('visualAssetPack')).toBe('cozy');
    expect(settings().get('bubbleSkinPreset')).toBe('cozyMug');
    expect(container.querySelector('.message-bubble-skin')).not.toBeNull();
    expect(container.querySelector<HTMLImageElement>('.message-decoration-asset')!.src).toContain('message-cozy-mug.webp');
    expect(container.querySelector<HTMLImageElement>('.chat-frame-decoration-asset')!.src).toContain('frame-pearl-dots.webp');
    await act(async () => button('None').click());
    expect(container.querySelector('.message-bubble-skin')).toBeNull();
    expect(container.querySelector('.message-decoration-asset')).toBeNull();
    expect(container.querySelector('.chat-frame-decoration-asset')).toBeNull();
  });

  it.each([
    ['Bubble skin', 'Bubble skin', 'Custom bubble URL', '.message-bubble-skin', 'bubbleSkinCustomUrl'],
    ['Message decoration', 'Decoration', 'Custom asset URL', '.message-decoration-asset', 'messageDecorationCustomUrl'],
    ['Frame decoration', 'Decoration', 'Custom frame URL', '.chat-frame-decoration-asset', 'chatFrameDecorationCustomUrl'],
  ])('renders the custom URL for %s and rejects an unsafe replacement', async (title, presetLabel, urlLabel, selector, key) => {
    await mount('Ассеты');
    const scope = await openSection(title);
    await select(presetLabel, 'custom', scope);
    const urlInput = control<HTMLInputElement>(urlLabel, 'input[type="text"]');
    await input(urlInput, 'https://example.com/custom.png', 'insertFromPaste');
    const rendered = container.querySelector<HTMLElement>(selector)!;
    expect(rendered instanceof HTMLImageElement ? rendered.src : rendered.style.backgroundImage).toContain('https://example.com/custom.png');
    expect(settings().get(key)).toBe('https://example.com/custom.png');
    await input(urlInput, 'javascript:alert(1)');
    const replaced = container.querySelector<HTMLElement>(selector);
    expect(replaced instanceof HTMLImageElement ? replaced.src : replaced?.style.backgroundImage ?? '').toContain('https://example.com/custom.png');
    expect(settings().get(key)).toBe('https://example.com/custom.png');
  });

  it.each([
    ['Bubble skin', 'Bubble skin', 'Custom bubble URL', '.message-bubble-skin', 'bubbleSkinCustomUrl'],
    ['Message decoration', 'Decoration', 'Custom asset URL', '.message-decoration-asset', 'messageDecorationCustomUrl'],
    ['Frame decoration', 'Decoration', 'Custom frame URL', '.chat-frame-decoration-asset', 'chatFrameDecorationCustomUrl'],
  ])('exports edits immediately and loads only the settled %s URL in preview', async (title, presetLabel, urlLabel, selector, key) => {
    await mount('Ассеты');
    const scope = await openSection(title);
    await select(presetLabel, 'custom', scope);
    const field = control<HTMLInputElement>(urlLabel, 'input[type="text"]');
    const imageUrl = () => {
      const image = container.querySelector<HTMLElement>(selector);
      return image instanceof HTMLImageElement ? image.src : image?.style.backgroundImage ?? '';
    };
    await input(field, 'https://example.com/seed.png', 'insertFromPaste');
    expect(imageUrl()).toContain('/seed.png');
    await input(field, 'https://example.com/a', 'insertText');
    expect(settings().get(key)).toBe('https://example.com/a');
    await act(async () => vi.advanceTimersByTime(200));
    await input(field, 'https://example.com/asset.png', 'insertText');
    expect(settings().get(key)).toBe('https://example.com/asset.png');
    await act(async () => vi.advanceTimersByTime(299));
    expect(imageUrl()).toContain('/seed.png');
    await act(async () => vi.advanceTimersByTime(1));
    expect(imageUrl()).toContain('/asset.png');

    await input(field, 'https://example.com/abandoned', 'insertText');
    await input(field, '', 'deleteContentBackward');
    expect(settings().get(key)).toBe('');
    expect(imageUrl()).toBe('');
    await act(async () => vi.advanceTimersByTime(300));
    expect(imageUrl()).toBe('');
  });

  it.each([
    ['Bubble skin', 'Outset', '12', '.message-bubble-skin', 'bubbleSkinOutset', '0.45', '0.86', '0.6'],
    ['Message decoration', 'Размер', '80', '.message-decoration-asset', 'messageDecorationSize', '0.86', '0.45', '0.6'],
    ['Frame decoration', 'Размер', '200', '.chat-frame-decoration-asset', 'chatFrameDecorationSize', '0.86', '0.86', '0.45'],
  ])('updates %s geometry and opacity without changing the other asset layers', async (title, sizeLabel, size, selector, key, bubbleOpacity, messageOpacity, frameOpacity) => {
    await mount('Ассеты');
    await act(async () => button('Cozy').click());
    const scope = await openSection(title);
    await range(sizeLabel, size, scope);
    await range('Прозрачность', '45', scope);
    const image = container.querySelector<HTMLElement>(selector)!;
    expect(image.style.opacity).toBe('0.45');
    if (title === 'Bubble skin') {
      expect(image.style.inset).toBe('-12px');
      expect(image.style.width).toBe('calc(100% + 24px)');
    } else {
      expect(image.style.width).toBe(`${size}px`);
      expect(image.style.height).toBe(`${size}px`);
    }
    expect(settings().get(key)).toBe(size);
    expect(settings().get('bubbleSkinPreset')).toBe('cozyMug');
    expect(settings().get('messageDecorationPreset')).toBe('cozyMug');
    expect(settings().get('chatFrameDecorationPreset')).toBe('pearlDots');
    expect(container.querySelector<HTMLElement>('.message-bubble-skin')!.style.opacity).toBe(bubbleOpacity);
    expect(container.querySelector<HTMLElement>('.message-decoration-asset')!.style.opacity).toBe(messageOpacity);
    expect(container.querySelector<HTMLElement>('.chat-frame-decoration-asset')!.style.opacity).toBe(frameOpacity);
  });

  it.each([
    ['Bubble skin', 'bubbleSkinOffsetX', 'bubbleSkinOffsetY', '.message-bubble-skin'],
    ['Message decoration', 'messageDecorationOffsetX', 'messageDecorationOffsetY', '.message-decoration-asset'],
    ['Frame decoration', 'chatFrameDecorationOffsetX', 'chatFrameDecorationOffsetY', '.chat-frame-decoration-asset'],
  ])('resets both offsets for %s without resetting its selected asset', async (title, xKey, yKey, selector) => {
    await mount('Ассеты', `?theme=dark&visualAssetPack=cozy&bubbleSkinPreset=cozyMug&messageDecorationPreset=cozyMug&chatFrameDecorationPreset=pearlDots&${xKey}=32&${yKey}=-19`);
    const scope = await openSection(title);
    expect(container.querySelector<HTMLElement>(selector)!.style.transform).toContain('translate(32px, -19px)');
    await act(async () => button('Reset', scope).click());
    expect(settings().get(xKey)).toBe('0');
    expect(settings().get(yKey)).toBe('0');
    expect(container.querySelector<HTMLElement>(selector)!.style.transform).not.toContain('translate(32px');
    expect(scope.textContent).toContain('X: 0px, Y: 0px');
  });

  it.each([
    ['Bubble skin', 'Bubble skin', 'Upload bubble', '.message-bubble-skin', 'bubbleSkinCustomUrl'],
    ['Message decoration', 'Decoration', 'Upload asset', '.message-decoration-asset', 'messageDecorationCustomUrl'],
    ['Frame decoration', 'Decoration', 'Upload frame', '.chat-frame-decoration-asset', 'chatFrameDecorationCustomUrl'],
  ])('keeps the latest uploaded %s image when an earlier FileReader completes after it', async (title, presetLabel, uploadLabel, selector, key) => {
    const readers = controlledFileReaders();
    await mount('Ассеты');
    const scope = await openSection(title);
    await select(presetLabel, 'custom', scope);
    await upload(uploadLabel, 'first image');
    const firstLoad = readers[0].onload!;
    await upload(uploadLabel, 'latest image');
    await act(async () => { readers[1].result = 'data:image/png;base64,bGF0ZXN0'; readers[1].onload!(); });
    const currentImage = () => {
      const element = container.querySelector<HTMLElement>(selector)!;
      return element instanceof HTMLImageElement ? element.src : element.style.backgroundImage;
    };
    expect(currentImage()).toContain('bGF0ZXN0');
    expect(settings().get(key)).toBe('data:image/png;base64,bGF0ZXN0');
    expect(control<HTMLInputElement>(uploadLabel, 'input[type="file"]').value).toBe('');
    await act(async () => { readers[0].result = 'data:image/png;base64,Zmlyc3Q='; firstLoad(); });
    expect(currentImage()).toContain('bGF0ZXN0');
    expect(settings().get(key)).toBe('data:image/png;base64,bGF0ZXN0');
  });

  it.each([
    ['Bubble skin', 'Bubble skin', 'Upload bubble', 'Custom bubble URL', '.message-bubble-skin', 'bubbleSkinCustomUrl'],
    ['Message decoration', 'Decoration', 'Upload asset', 'Custom asset URL', '.message-decoration-asset', 'messageDecorationCustomUrl'],
    ['Frame decoration', 'Decoration', 'Upload frame', 'Custom frame URL', '.chat-frame-decoration-asset', 'chatFrameDecorationCustomUrl'],
  ])('preserves a newer manual %s URL when a pending upload finishes', async (title, presetLabel, uploadLabel, urlLabel, selector, key) => {
    const readers = controlledFileReaders();
    await mount('Ассеты');
    const scope = await openSection(title);
    await select(presetLabel, 'custom', scope);
    await upload(uploadLabel, 'pending image');
    const lateLoad = readers[0].onload!;
    await input(control<HTMLInputElement>(urlLabel, 'input[type="text"]'), 'https://example.com/newer-manual.png', 'insertFromPaste');
    expect(settings().get(key)).toBe('https://example.com/newer-manual.png');
    await act(async () => { readers[0].result = 'data:image/png;base64,c3RhbGU='; lateLoad(); });
    const rendered = container.querySelector<HTMLElement>(selector)!;
    expect(rendered instanceof HTMLImageElement ? rendered.src : rendered.style.backgroundImage).toContain('https://example.com/newer-manual.png');
    expect(settings().get(key)).toBe('https://example.com/newer-manual.png');
    expect(control<HTMLInputElement>(urlLabel, 'input[type="text"]').value).toBe('https://example.com/newer-manual.png');
  });

  it('accepts a custom bubble data URI typed character by character and restores the valid URL after an invalid draft is blurred', async () => {
    await mount('Ассеты');
    await select('Bubble skin', 'custom');
    const urlInput = control<HTMLInputElement>('Custom bubble URL', 'input[type="text"]');
    const dataUrl = 'data:image/png;base64,bGF0ZXN0';
    await act(async () => urlInput.focus());
    for (const character of dataUrl) await input(urlInput, urlInput.value + character);
    expect(urlInput.value).toBe(dataUrl);
    await act(async () => urlInput.blur());
    expect(settings().get('bubbleSkinCustomUrl')).toBe(dataUrl);
    expect(container.querySelector<HTMLElement>('.message-bubble-skin')!.style.backgroundImage).toContain(dataUrl);
    await act(async () => urlInput.focus());
    await input(urlInput, 'data:image/');
    expect(settings().get('bubbleSkinCustomUrl')).toBe(dataUrl);
    expect(container.querySelector<HTMLElement>('.message-bubble-skin')!.style.backgroundImage).toContain(dataUrl);
    await act(async () => urlInput.blur());
    expect(urlInput.value).toBe(dataUrl);
  });

  it('ignores an upload completion after leaving its asset controls', async () => {
    const readers = controlledFileReaders();
    await mount('Ассеты', '?theme=dark&bubbleSkinPreset=custom&bubbleSkinCustomUrl=https%3A%2F%2Fexample.com%2Foriginal.png');
    await upload('Upload bubble', 'pending image');
    const lateLoad = readers[0].onload!;
    await act(async () => button('Стиль').click());
    await act(async () => { readers[0].result = 'data:image/png;base64,c3RhbGU='; lateLoad(); });
    expect(settings().get('bubbleSkinCustomUrl')).toBe('https://example.com/original.png');
    expect(container.querySelector<HTMLElement>('.message-bubble-skin')!.style.backgroundImage).toContain('https://example.com/original.png');
    await act(async () => button('Ассеты').click());
    expect(control<HTMLInputElement>('Custom bubble URL', 'input').value).toBe('https://example.com/original.png');
  });
});
