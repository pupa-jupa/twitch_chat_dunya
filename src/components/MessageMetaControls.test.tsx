// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG, type OverlayConfig } from '../types/chat';
import { EventLabelControls, TimestampControls, RepeatBadgeControls } from './MessageMetaControls';

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.createElement('div'); document.body.append(container); root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.unstubAllGlobals(); });
function field(label: string) {
  const caption = [...container.querySelectorAll<HTMLSpanElement>('span[id]')].find(node => node.textContent?.startsWith(label));
  expect(caption).toBeDefined();
  return container.querySelector<HTMLInputElement>(`input[aria-labelledby="${caption!.id}"]`)!;
}

describe('metadata controls', () => {
  it('edits shared event typography, foreground, background and effects', async () => {
    const changes: Array<[keyof OverlayConfig, OverlayConfig[keyof OverlayConfig]]> = [];
    await act(async () => { root.render(<EventLabelControls config={DEFAULT_CONFIG} onUpdate={(key, value) => changes.push([key, value])} />); });
    expect(field('Размер подписи события').value).toBe('12');
    expect(field('Цвет подписи события').value).toBe('#ffffff');
    expect(field('Подложка события').value).toBe('#21182b');
    expect(field('Свечение подписи').value).toBe('0');
    expect(field('Обводка подписи').value).toBe('0');
    const size = field('Размер подписи события');
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(size, '14');
      size.dispatchEvent(new Event('input', { bubbles: true }));
      size.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: 'ArrowRight' }));
    });
    expect(changes).toContainEqual(['eventLabelFontSize', 14]);
  });

  it('restricts event label size and padding controls to the Kiku safe range', async () => {
    await act(async () => { root.render(<EventLabelControls config={{ ...DEFAULT_CONFIG, theme: 'kiku' }} onUpdate={() => undefined} />); });
    expect(field('Размер подписи события').max).toBe('16');
    expect(field('Отступ подписи по X').max).toBe('8');
    expect(field('Отступ подписи по Y').max).toBe('4');
  });

  it('exposes timestamp and repeat badge styles with their stored values', async () => {
    const config = { ...DEFAULT_CONFIG, timestampFontSize: 14, timestampOpacity: 95,
      timestampColor: '#123456', repeatBadgeFontSize: 13, repeatBadgeBg: '#654321' };
    await act(async () => { root.render(<><TimestampControls config={config} onUpdate={() => undefined} /><RepeatBadgeControls config={config} onUpdate={() => undefined} /></>); });
    expect(field('Размер времени').value).toBe('14');
    expect(field('Цвет времени').value).toBe('#123456');
    expect(field('Непрозрачность времени').value).toBe('95');
    expect(field('Размер счётчика повторов').value).toBe('13');
    expect(field('Подложка счётчика').value).toBe('#654321');
  });
});
