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
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => window.setTimeout(() => callback(16), 16));
  vi.stubGlobal('cancelAnimationFrame', (handle: number) => window.clearTimeout(handle));
  window.history.replaceState({}, '', '/?theme=kiku&hideAfter=1&animationSpeed=100');
  window.localStorage.clear();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function button(text: string) {
  const found = [...container.querySelectorAll<HTMLButtonElement>('button')].find(element => element.textContent?.trim() === text || element.getAttribute('aria-label') === text);
  if (!found) throw new Error(`Missing button ${text}`);
  return found;
}

describe('Kiku workspace interactions', () => {
  it('opens each page in place and retains the layer selected for editing', async () => {
    await act(async () => root.render(<ConfiguratorV2 onLaunchOverlay={() => {}} />));
    const channel = container.querySelector('[aria-label="Twitch канал"]');
    const stage = container.querySelector('[data-kiku-stage]');
    expect(stage).toBeTruthy();
    expect(channel).toBeTruthy();
    for (const [page, label] of [['Текст', 'Размер имени'], ['Цвета', 'Цвет времени'], ['Чат', 'Скрывать ботов'], ['Эффекты', 'Блик на карточках'], ['Слои', 'Слои сцены']]) {
      await act(async () => button(page).click());
      expect(container.textContent).toContain(label);
      expect(container.querySelector('[data-kiku-stage]')).toBe(stage);
      expect(container.querySelector('[aria-label="Twitch канал"]')).toBe(channel);
    }
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Выбрать слой: Лапка"]')!.click());
    await act(async () => button('Сцена').click());
    expect(container.querySelector('[data-kiku-edit-target="paw"]')?.getAttribute('aria-pressed')).toBe('true');
    expect(container.querySelector('[aria-label="Лапка: X"]')).toBeTruthy();
  });

  it('restores auto-hidden cards for editing without changing the exported hide timer', async () => {
    await act(async () => root.render(<ConfiguratorV2 onLaunchOverlay={() => {}} />));
    await act(async () => button('Пауза').click());
    await act(async () => vi.advanceTimersByTime(2000));
    expect(container.querySelectorAll('.kiku-message').length).toBe(0);
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Редактировать композицию"]')!.click());
    expect(container.querySelectorAll('[data-kiku-edit-target="body"]').length).toBeGreaterThan(0);
    const url = container.querySelector<HTMLInputElement>('[aria-label="URL для OBS Browser Source"]')!.value;
    expect(new URL(url).searchParams.get('hideAfter')).toBe('1');
    expect(button('Старт').disabled).toBe(true);
  });

  it('selects the available chat target when a selected frame disappears in room mode', async () => {
    await act(async () => root.render(<ConfiguratorV2 onLaunchOverlay={() => {}} />));
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Редактировать композицию"]')!.click());
    await act(async () => button('Рамка и чат').click());
    expect(container.querySelector('[data-kiku-edit-target="frame"]')!.getAttribute('aria-pressed')).toBe('true');
    await act(async () => button('Комната').click());
    expect(container.querySelector('[data-kiku-edit-target="frame"]')).toBeNull();
    expect(container.querySelector('[data-kiku-edit-target="chat"]')!.getAttribute('aria-pressed')).toBe('true');
  });
});
