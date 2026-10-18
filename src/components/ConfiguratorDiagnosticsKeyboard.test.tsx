// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfiguratorV2 } from './ConfiguratorV2';

let root: Root;
let container: HTMLDivElement;
const baseQuery = 'theme=dark&fontSize=22&hideAfter=0&enableParticles=false&animatedGradient=false&backdropBlur=0&animationIn=none&animationOut=none&textShadow=dark&contrastGuard=true&previewCanvasWidth=400';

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

function button(label: string) {
  const found = [...container.querySelectorAll<HTMLButtonElement>('button')]
    .find(element => (element.getAttribute('aria-label') ?? element.textContent?.replace(/[▲▼]/g, '').trim()) === label);
  if (!found) throw new Error(`Missing button: ${label}`);
  return found;
}

async function click(label: string) { await act(async () => button(label).click()); }

function control(label: string) {
  const found = [...container.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input, select')]
    .find(element => element.getAttribute('aria-label') === label || element.getAttribute('aria-labelledby')?.split(' ')
      .some(id => document.getElementById(id)?.firstChild?.textContent?.trim() === label));
  if (!found) throw new Error(`Missing control: ${label}`);
  return found;
}

async function change(label: string, value: string) {
  const element = control(label);
  await act(async () => {
    const prototype = element instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(element, value);
    element.dispatchEvent(new Event(element instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
    if (element.type === 'range') element.dispatchEvent(new Event('pointerup', { bubbles: true }));
  });
}

async function toggle(label: string) {
  const element = container.querySelector<HTMLButtonElement>(`[role="switch"][aria-label="${label}"]`);
  if (!element) throw new Error(`Missing switch: ${label}`);
  await act(async () => element.click());
}

function params() { return new URL(control('URL для OBS Browser Source').value).searchParams; }
function diagnostic(type: string) {
  return [...container.querySelectorAll<HTMLParagraphElement>('aside p')]
    .find(element => element.textContent?.startsWith(`${type}: `));
}
async function mount(patch: Record<string, string> = {}) {
  const query = new URLSearchParams(baseQuery);
  for (const [key, value] of Object.entries(patch)) query.set(key, value);
  window.history.replaceState({}, '', `/editor?${query}`);
  await act(async () => root.render(<ConfiguratorV2 onLaunchOverlay={() => {}} />));
  await click('Пауза');
  await act(async () => vi.advanceTimersByTime(16));
}

describe('diagnostics in the real editor', () => {
  it.each(['OBS', 'Точная настройка и диагностика'])('shows a contrast danger in %s and removes it when a text outline is added', async tab => {
    await mount({ bubbleBackgroundMode: 'none', messageBgOpacity: '0', textShadow: 'none', messageTextStrokeWidth: '0' });
    await click(tab);
    expect(diagnostic('contrast')?.classList.contains('text-red-300')).toBe(true);
    expect(diagnostic('contrast')?.textContent).toContain('Transparent messages need shadow or text outline');
    expect(params().get('messageBgOpacity')).toBe('0');
    expect(params().get('messageTextStrokeWidth')).toBe('0');
    await click('Стиль');
    await click('Цвета');
    await change('Обводка текста', '1');
    await click(tab);
    expect(diagnostic('contrast')).toBeUndefined();
    expect(params().get('messageTextStrokeWidth')).toBe('1');
    expect(params().get('bubbleBackgroundMode')).toBe('none');
  });

  it.each(['OBS', 'Точная настройка и диагностика'])('shows performance information in %s and clears it through reduced motion', async tab => {
    await mount({ animatedGradient: 'true', reducedMotion: 'false' });
    await click(tab);
    expect(diagnostic('performance')?.classList.contains('text-white/45')).toBe(true);
    expect(diagnostic('performance')?.textContent).toContain('OBS Browser Source');
    await click('Поведение');
    await click('Анимации');
    await toggle('Reduced motion');
    await click(tab);
    expect(diagnostic('performance')).toBeUndefined();
    expect(params().get('reducedMotion')).toBe('true');
    expect(params().get('animatedGradient')).toBe('true');
  });

  it('removes the wide-canvas information after switching to inline without shrinking the canvas', async () => {
    await mount({ previewCanvasWidth: '960', layoutStyle: 'vertical' });
    await click('Точная настройка и диагностика');
    expect(diagnostic('layout')?.classList.contains('text-white/45')).toBe(true);
    await click('OBS');
    await change('Стиль разметки', 'inline');
    expect(diagnostic('layout')).toBeUndefined();
    await click('Точная настройка и диагностика');
    expect(diagnostic('layout')).toBeUndefined();
    expect(params().get('layoutStyle')).toBe('inline');
    expect(params().get('previewCanvasWidth')).toBe('960');
    expect(container.querySelectorAll('.configurator-preview [data-chat-message-id]').length).toBeGreaterThan(0);
  });

  it('removes guard diagnostics while preserving independent performance information', async () => {
    await mount({
      fontSize: '12', minReadableFontSize: '20', bubbleBackgroundMode: 'none', messageBgOpacity: '0',
      textShadow: 'none', messageTextStrokeWidth: '0', animatedGradient: 'true', reducedMotion: 'false',
    });
    await click('Точная настройка и диагностика');
    expect(diagnostic('readability')?.classList.contains('text-amber-300')).toBe(true);
    expect(diagnostic('contrast')?.classList.contains('text-red-300')).toBe(true);
    expect(diagnostic('performance')?.classList.contains('text-white/45')).toBe(true);
    await click('OBS');
    await click('Читаемость');
    await toggle('Contrast guard');
    await click('Точная настройка и диагностика');
    expect(diagnostic('readability')).toBeUndefined();
    expect(diagnostic('contrast')).toBeUndefined();
    expect(diagnostic('performance')).toBeDefined();
    expect(params().get('contrastGuard')).toBe('false');
    expect(params().get('fontSize')).toBe('12');
  });

  it('returns to the clean state after removing a performance-heavy setting', async () => {
    await mount({ backdropBlur: '18', reducedMotion: 'false' });
    await click('Точная настройка и диагностика');
    expect(diagnostic('performance')).toBeDefined();
    await click('Стиль');
    await change('Blur', '0');
    await click('Точная настройка и диагностика');
    expect(diagnostic('performance')).toBeUndefined();
    expect(container.querySelector('aside')?.textContent).toContain('Diagnostics clean');
    expect(params().get('backdropBlur')).toBe('0');
  });
});

describe('demo message keyboard input', () => {
  it('keeps an IME confirmation in the draft and sends once on the next Enter after composition', async () => {
    await mount();
    await click('Очистить');
    const input = control('Тестовое сообщение');
    await act(async () => input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, data: '' })));
    await change('Тестовое сообщение', 'こんにちは');
    await act(async () => input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true })));
    expect(input.value).toBe('こんにちは');
    expect(container.querySelectorAll('[data-chat-message-id]')).toHaveLength(0);
    await act(async () => input.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: 'こんにちは' })));
    await act(async () => input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: false, bubbles: true })));
    expect(input.value).toBe('');
    const messages = container.querySelectorAll('[data-chat-message-id]');
    expect(messages).toHaveLength(1);
    expect(messages[0].textContent).toContain('こんにちは');
  });
});
