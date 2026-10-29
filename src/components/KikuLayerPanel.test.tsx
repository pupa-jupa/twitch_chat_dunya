// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG } from '../types/chat';
import type { KikuEditTarget } from '../utils/kikuComposition';
import { KikuLayerPanel } from './KikuLayerPanel';

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

function Harness({ scope = 'card' }: { scope?: 'card' | 'scene' }) {
  const [config, setConfig] = useState({ ...DEFAULT_CONFIG, kikuNameplateOffsetY: 55 });
  const [selected, setSelected] = useState<KikuEditTarget>('chat');
  const [editing, setEditing] = useState(false);
  return <>
    <KikuLayerPanel scope={scope} config={config} selectedTarget={selected} editing={editing}
      onUpdate={(key, value) => setConfig(current => ({ ...current, [key]: value }))}
      onSelectTarget={setSelected} onEditingChange={setEditing} />
    <output>{JSON.stringify({ order: config.kikuCardLayerOrder, sceneOrder: config.kikuSceneLayerOrder, y: config.kikuNameplateOffsetY, selected, editing })}</output>
  </>;
}
const state = () => JSON.parse(container.querySelector('output')!.textContent!);
const button = (name: string) => [...container.querySelectorAll<HTMLButtonElement>('button')].find(item => item.getAttribute('aria-label') === name || item.textContent === name)!;
const order = () => [...container.querySelectorAll('[data-layer-id]')].map(item => item.getAttribute('data-layer-id'));

describe('Kiku layer controls', () => {
  it('identifies the message layer when its flower is selected independently', async () => {
    await act(async () => root.render(<KikuLayerPanel scope="card" config={DEFAULT_CONFIG} onUpdate={() => {}} selectedTarget="flower" editing />));
    expect(button('Выбрать слой: Плашка сообщения').getAttribute('aria-pressed')).toBe('true');
    expect(container.querySelector('[data-selected="true"]')?.getAttribute('data-layer-id')).toBe('body');
  });
  it('explains front-to-back order and links selection to the preview editor', async () => {
    await act(async () => root.render(<Harness />));
    expect(order()).toEqual(['roleMarker', 'paw', 'nameplate', 'body']);
    expect(container.textContent).toContain('Передний план');
    expect(container.textContent).toContain('Задний план');
    await act(async () => button('Выбрать слой: Плашка имени').click());
    expect(state()).toMatchObject({ selected: 'nameplate', editing: true, y: 55 });
    expect(button('Выбрать слой: Плашка имени').getAttribute('aria-pressed')).toBe('true');
  });

  it('moves a selected part above and below others without changing its coordinates', async () => {
    await act(async () => root.render(<Harness />));
    await act(async () => button('Плашка имени: выше').click());
    expect(state()).toMatchObject({ order: 'roleMarker,nameplate,paw,body', selected: 'nameplate', y: 55 });
    await act(async () => button('На передний план').click());
    expect(order()).toEqual(['nameplate', 'roleMarker', 'paw', 'body']);
    expect(button('Плашка имени: выше').disabled).toBe(true);
    await act(async () => button('На задний план').click());
    expect(order()).toEqual(['roleMarker', 'paw', 'body', 'nameplate']);
    expect(button('Плашка имени: ниже').disabled).toBe(true);
    await act(async () => button('Исходный порядок').click());
    expect(state()).toMatchObject({ order: DEFAULT_CONFIG.kikuCardLayerOrder, y: 55, selected: 'nameplate' });
  });

  it('supports keyboard layer moves while retaining focus on the same part', async () => {
    await act(async () => root.render(<Harness />));
    const selection = button('Выбрать слой: Плашка имени');
    selection.focus();
    await act(async () => selection.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', altKey: true, bubbles: true })));
    expect(state().order).toBe('roleMarker,nameplate,paw,body');
    expect(document.activeElement).toBe(selection);
    await act(async () => selection.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: true, bubbles: true })));
    expect(state().order).toBe(DEFAULT_CONFIG.kikuCardLayerOrder);
  });

  it('reorders scene layers without changing the message layer order', async () => {
    await act(async () => root.render(<Harness scope="scene" />));
    expect(order()).toEqual(['chat', 'frame']);
    await act(async () => button('Рамка: выше').click());
    expect(state()).toMatchObject({ sceneOrder: 'frame,chat', order: DEFAULT_CONFIG.kikuCardLayerOrder, selected: 'frame', editing: true });
  });
});
