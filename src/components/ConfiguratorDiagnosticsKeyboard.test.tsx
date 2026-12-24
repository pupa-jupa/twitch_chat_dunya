// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfiguratorV2 } from './ConfiguratorV2';

let root: Root;
let container: HTMLDivElement;
const baseQuery = 'layoutTemplate=catBubble&showDiagnostics=true&fontSize=22&hideAfter=0&enableParticles=false&animatedGradient=false&backdropBlur=0&animationIn=none&animationOut=none&textShadow=dark&contrastGuard=true&previewCanvasWidth=400';

const dialogDescriptors = Object.getOwnPropertyDescriptors(HTMLDialogElement.prototype);
beforeEach(() => {
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true; } },
    close: { configurable: true, value(this: HTMLDialogElement) { this.open = false; } },
  });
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
  for (const name of ['showModal', 'close']) {
    if (dialogDescriptors[name]) Object.defineProperty(HTMLDialogElement.prototype, name, dialogDescriptors[name]);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, name);
  }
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
async function diagnostics() {
  await click('Ещё');
  await click('Проверка настроек');
  const modal = container.querySelector<HTMLDialogElement>('dialog[open]')!;
  expect(document.getElementById(modal.getAttribute('aria-labelledby')!)?.textContent).toBe('Проверка настроек');
  return modal;
}
function diagnostic(type: string) {
  return container.querySelector<HTMLElement>(`dialog[open] [data-diagnostic="${type}"]`);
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
  it('toggles the notice separately for each design without hiding the actual checks', async () => {
    await mount({ backdropBlur: '18', showDiagnostics: 'false' });
    const notice = () => container.querySelector('footer .diagnostic-notice');
    expect(notice()).toBeNull();
    await diagnostics();
    expect(diagnostic('performance')).not.toBeNull();
    await toggle('Показывать предупреждения');
    await click('Закрыть окно');
    expect(params().get('showDiagnostics')).toBe('true');
    expect(notice()?.textContent).toContain('1');
    await click('Kiku');
    expect(params().get('showDiagnostics')).toBe('false');
    expect(notice()).toBeNull();
    await click('Котики');
    await click('Замечания · 1');
    expect(diagnostic('performance')).not.toBeNull();
    await toggle('Показывать предупреждения');
    await click('Закрыть окно');
    expect(notice()).toBeNull();
    expect(params().get('showDiagnostics')).toBe('false');
  });

  it('clears the contrast danger once the text has an outline', async () => {
    await mount({ bubbleBackgroundMode: 'none', messageBgOpacity: '0', textShadow: 'none', messageTextStrokeWidth: '0' });
    await diagnostics();
    expect(diagnostic('contrast')?.dataset.severity).toBe('danger');
    expect(diagnostic('contrast')?.textContent).toBeTruthy();
    expect(params().get('messageBgOpacity')).toBe('0');
    expect(params().get('messageTextStrokeWidth')).toBe('0');
    await click('Закрыть окно');
    await click('Эффекты');
    await change('Обводка текста', '1');
    await diagnostics();
    expect(diagnostic('contrast')).toBeNull();
    expect(params().get('messageTextStrokeWidth')).toBe('1');
    expect(params().get('bubbleBackgroundMode')).toBe('none');
  });

  it('clears performance information through reduced motion without unsetting the gradient', async () => {
    await mount({ animatedGradient: 'true', reducedMotion: 'false' });
    await diagnostics();
    expect(diagnostic('performance')?.dataset.severity).toBe('info');
    expect(diagnostic('performance')?.textContent).toContain('OBS');
    await click('Закрыть окно');
    await click('Эффекты');
    await toggle('Уменьшить движение');
    await diagnostics();
    expect(diagnostic('performance')).toBeNull();
    expect(params().get('reducedMotion')).toBe('true');
    expect(params().get('animatedGradient')).toBe('true');
  });

  it('removes the wide-canvas notice at the width limit without changing the layout', async () => {
    await mount({ previewCanvasWidth: '960' });
    await diagnostics();
    expect(diagnostic('layout')?.dataset.severity).toBe('info');
    await click('Закрыть окно');
    await click('Холст');
    await change('Ширина', '700');
    await diagnostics();
    expect(diagnostic('layout')).toBeNull();
    expect(params().get('layoutStyle')).toBe('vertical');
    expect(params().get('previewCanvasWidth')).toBe('700');
    expect(container.querySelectorAll('.configurator-preview [data-chat-message-id]').length).toBeGreaterThan(0);
  });

  it('removes guard diagnostics while preserving independent performance information', async () => {
    await mount({
      fontSize: '12', minReadableFontSize: '20', bubbleBackgroundMode: 'none', messageBgOpacity: '0',
      textShadow: 'none', messageTextStrokeWidth: '0', animatedGradient: 'true', reducedMotion: 'false',
    });
    await diagnostics();
    expect(diagnostic('readability')?.dataset.severity).toBe('warning');
    expect(diagnostic('contrast')?.dataset.severity).toBe('danger');
    expect(diagnostic('performance')?.dataset.severity).toBe('info');
    await click('Закрыть окно');
    await click('Текст');
    await click('Читаемость');
    await toggle('Защита контраста');
    await diagnostics();
    expect(diagnostic('readability')).toBeNull();
    expect(diagnostic('contrast')).toBeNull();
    expect(diagnostic('performance')).not.toBeNull();
    expect(params().get('contrastGuard')).toBe('false');
    expect(params().get('fontSize')).toBe('12');
  });

  it('returns to the clean state after removing a performance-heavy setting', async () => {
    await mount({ backdropBlur: '18', reducedMotion: 'false' });
    await diagnostics();
    expect(diagnostic('performance')).not.toBeNull();
    await click('Закрыть окно');
    await click('Вид');
    await click('Форма и заливка');
    await change('Размытие', '0');
    const dialog = await diagnostics();
    expect(diagnostic('performance')).toBeNull();
    expect(dialog.textContent).toContain('Замечаний нет');
    expect(params().get('backdropBlur')).toBe('0');
  });

  it('dismisses the menu via Escape and restores keyboard focus to its trigger', async () => {
    await mount();
    await click('Ещё');
    const item = button('Проверка настроек');
    item.focus();
    await act(async () => item.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    expect(document.activeElement).toBe(button('Ещё'));
    expect(button('Ещё').getAttribute('aria-expanded')).toBe('false');
    expect(container.querySelector('dialog')).toBeNull();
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
