// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfiguratorV2 } from './ConfiguratorV2';

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => window.setTimeout(() => callback(16), 16));
  vi.stubGlobal('cancelAnimationFrame', (id: number) => window.clearTimeout(id));
  window.localStorage.clear();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  window.localStorage.clear();
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
async function mount(theme = 'custom') {
  window.history.replaceState({}, '', `/editor?theme=${theme}&channel=quick_test&hideAfter=0&animationIn=none&enableShimmer=false`);
  await act(async () => root.render(<ConfiguratorV2 onLaunchOverlay={() => {}} />));
}
async function click(name: string) {
  const button = [...container.querySelectorAll<HTMLButtonElement>('button')]
    .find(element => (element.getAttribute('aria-label') ?? element.textContent?.replace(/[▲▼]/g, '').trim()) === name);
  if (!button) throw new Error(`Missing button: ${name}`);
  await act(async () => button.click());
}
function input(label: string, type = 'text') {
  const field = [...container.querySelectorAll<HTMLInputElement>('input')].find(element => element.type === type
    && element.getAttribute('aria-labelledby')?.split(' ').some(id => document.getElementById(id)?.firstChild?.textContent?.trim() === label));
  if (!field) throw new Error(`Missing input: ${label}`);
  return field;
}
async function color(label: string, value: string) {
  const field = input(label);
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, value);
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(new Event('focusout', { bubbles: true }));
    vi.advanceTimersByTime(20);
  });
}
function params() { return new URL(container.querySelector<HTMLInputElement>('[aria-label="URL для OBS Browser Source"]')!.value).searchParams; }

describe('quick access to Kiku and shared settings', () => {
  it.each(['Вид', 'Текст', 'Цвета', 'Чат', 'Эффекты', 'Холст'])(
    'restores the selected tab independently for both designs: %s', async tab => {
      await mount();
      const selected = () => container.querySelector('nav button[aria-pressed="true"]')?.textContent?.trim();
      const tabs = () => [...container.querySelectorAll('nav button')].map(b => b.textContent?.trim());
      expect(tabs()).toEqual(['Вид', 'Текст', 'Цвета', 'Чат', 'Эффекты', 'Холст']);
      await click(tab);
      await click('Kiku');
      expect(params().get('theme')).toBe('kiku');
      expect(tabs()).toEqual(['Сцена', 'Текст', 'Цвета', 'Чат', 'Эффекты', 'Слои']);
      await click('Слои');
      await click('Котики');
      expect(params().get('channel')).toBe('quick_test');
      expect(params().get('layoutTemplate')).toBe('catBubble');
      expect(selected()).toBe(tab);
      await click('Kiku');
      expect(selected()).toBe('Слои');
    },
  );

  it('collects colors from different categories and keeps existing controls in sync', async () => {
    await mount();
    await click('Цвета');
    await color('Цвет текста', '#123456');
    await color('Фон сообщения', '#223344');
    await color('Подложка события', '#334455');
    await color('Цвет рамки контейнера', '#445566');
    await color('Цвет упоминания', '#556677');
    expect(Object.fromEntries(['textColor', 'messageBg', 'eventLabelBg', 'chatFrameBorderColor', 'mentionColor'].map(key => [key, params().get(key)])))
      .toEqual({ textColor: '#123456', messageBg: '#223344', eventLabelBg: '#334455', chatFrameBorderColor: '#445566', mentionColor: '#556677' });
    await click('Текст');
    expect(input('Цвет текста').value).toBe('#123456');
    await color('Цвет текста', '#abcdef');
    await click('Цвета');
    expect(input('Цвет текста').value).toBe('#abcdef');
  });

  it('offers only effective Kiku colors and synchronizes the original text controls', async () => {
    await mount('kiku');
    await click('Цвета');
    expect(() => input('Фон сообщения')).toThrow();
    await color('Цвет текста', '#123456');
    await color('Цвет имени', '#456789');
    await color('Цвет счётчика повторов', '#abcdef');
    expect(params().get('textColor')).toBe('#123456');
    expect(container.querySelector<HTMLElement>('.kiku-message')!.style.getPropertyValue('--kiku-name-color')).toBe('#456789');
    await click('Текст');
    expect(input('Цвет текста').value).toBe('#123456');
    expect(input('Цвет имени').value).toBe('#456789');
    await color('Цвет текста', '#fedcba');
    await click('Цвета');
    expect(input('Цвет текста').value).toBe('#fedcba');
    expect(input('Цвет счётчика повторов').value).toBe('#abcdef');
  });

  it.each(['custom', 'kiku'])('updates shared effect settings in %s and respects reduced motion', async theme => {
    await mount(theme);
    await click('Эффекты');
    await click('Блик на карточках');
    expect(params().get('enableShimmer')).toBe('true');
    if (theme === 'kiku') expect(container.querySelector('[data-kiku-shimmer]')).not.toBeNull();
    await click('Уменьшить движение');
    expect(params().get('reducedMotion')).toBe('true');
    if (theme === 'kiku') expect(container.querySelector('[data-kiku-shimmer]')).toBeNull();
    else expect(container.querySelector('[data-floating="true"]')).toBeNull();
    await click(theme === 'kiku' ? 'Котики' : 'Kiku');
    expect(params().get('reducedMotion')).toBe('false');
    expect(params().get('enableShimmer')).toBe('false');
  });
});
