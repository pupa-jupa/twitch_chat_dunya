// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ReactNode } from 'react';
import { DEFAULT_CONFIG, type ChatMessage } from '../types/chat';
import { KikuMessage } from './KikuMessage';
import { KikuFrame } from './KikuFrame';

const message: ChatMessage = { id: 'layer-test', username: 'viewer', displayName: 'Viewer', color: '#ffffff', message: 'Hi', badges: [], emotes: [], timestamp: 1, isSubscriber: false, isMod: false, isVip: false, isBroadcaster: false, isAction: false };
function render(node: ReactNode): HTMLDivElement {
  const container = document.createElement('div');
  container.innerHTML = renderToStaticMarkup(node);
  return container;
}
const directLayers = (svg: Element) => Array.from(svg.children).filter(child => child.hasAttribute('data-kiku-layer'));
const ids = (layers: Element[]) => layers.map(layer => layer.getAttribute('data-kiku-layer'));

describe('Kiku atomic SVG painter layers', () => {
  it('keeps every SVG reference local even when message IDs collide after escaping', () => {
    const config = { ...DEFAULT_CONFIG, enableShimmer: true };
    const container = render(<>{['a:b', 'a-b', 'a-b'].map((id, i) =>
      <KikuMessage key={i} message={{ ...message, id }} config={config}>Hi</KikuMessage>)}</>);
    const ids = [...container.querySelectorAll('[id]')].map(node => node.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const card of container.querySelectorAll('.kiku-message-vector')) {
      const local = new Set([...card.querySelectorAll('[id]')].map(node => node.id));
      for (const ref of card.innerHTML.matchAll(/url\(#([^)]+)\)/g)) expect(local.has(ref[1])).toBe(true);
    }
  });
  it('positions the flower independently while following its message layer', () => {
    const config = { ...DEFAULT_CONFIG, kikuBodyOffsetX: 12, kikuBodyOffsetY: -8, kikuFlowerOffsetX: 25, kikuFlowerOffsetY: 10 };
    const container = render(<KikuMessage message={message} config={config}>Hi</KikuMessage>);
    const flower = container.querySelector('.kiku-message-flower');
    expect(flower).not.toBeNull();
    expect(flower!.getAttribute('transform')).toBe('translate(25 10)');
    expect(flower!.parentElement!.getAttribute('transform')).toBe('translate(12 -8)');
    expect(flower!.closest('[data-kiku-layer]')!.getAttribute('data-kiku-layer')).toBe('body');
    expect(flower!.querySelector('image')?.getAttribute('href') === container.querySelector('.kiku-message-vector-artwork')?.getAttribute('href')).toBe(false);
  });
  it('masks each shimmer to its own visible artwork without spanning transparent card gaps', () => {
    const container = render(<KikuMessage message={message} config={{ ...DEFAULT_CONFIG, enableShimmer: true }}>Hi</KikuMessage>);
    for (const layer of ['body', 'nameplate', 'roleMarker']) {
      const shimmer = container.querySelector(`[data-kiku-layer="${layer}"] [data-kiku-shimmer]`);
      expect(shimmer, layer).not.toBeNull();
      const maskId = shimmer!.getAttribute('mask')?.match(/^url\(#(.+)\)$/)?.[1];
      expect(maskId, layer).toBeTruthy();
      const mask = container.querySelector(`[id="${maskId}"]`)!;
      expect(mask.getAttribute('mask-type')).toBe('alpha');
      expect(mask.querySelector(layer === 'nameplate' ? 'rect[rx="6"]' : 'image')).not.toBeNull();
    }
  });
  it('paints the default four atomic card layers from back to front', () => {
    const container = render(<KikuMessage message={message} config={DEFAULT_CONFIG}>body-copy</KikuMessage>);
    const layers = directLayers(container.querySelector('.kiku-message-vector')!);
    expect(ids(layers)).toEqual(['body', 'nameplate', 'paw', 'roleMarker']);
    expect(layers.every(layer => layer.getAttribute('data-kiku-layer-scope') === 'card')).toBe(true);
    const body = layers[0];
    const nameplate = layers[1];
    expect(body.querySelector('.kiku-message-vector-artwork')).not.toBeNull();
    expect(body.querySelector('.kiku-message-copy')?.textContent).toBe('body-copy');
    expect(body.querySelector('.kiku-nameplate')).toBeNull();
    expect(nameplate.querySelector('.kiku-nameplate-surface')).not.toBeNull();
    expect(nameplate.querySelector('.kiku-nameplate-text')?.textContent).toBe('Viewer');
    expect(nameplate.querySelector('.kiku-message-copy')).toBeNull();
  });

  it('uses custom card order without borrowing the scene order', () => {
    const config = { ...DEFAULT_CONFIG, kikuCardLayerOrder: 'body,paw,roleMarker,nameplate', kikuSceneLayerOrder: 'frame,chat' };
    const container = render(<KikuMessage message={message} config={config}>Hi</KikuMessage>);
    expect(ids(directLayers(container.querySelector('.kiku-message-vector')!))).toEqual(['nameplate', 'roleMarker', 'paw', 'body']);
  });

  it('moves body artwork and shimmer once alongside the existing text coordinates', () => {
    const config = { ...DEFAULT_CONFIG, kikuBodyOffsetX: -8, kikuBodyOffsetY: 12, enableShimmer: true };
    const container = render(<KikuMessage message={message} config={config}>Hi</KikuMessage>);
    const body = container.querySelector('[data-kiku-layer="body"]')!;
    expect(body).not.toBeNull();
    const artwork = body.querySelector('.kiku-message-vector-artwork')!;
    expect(artwork.parentElement?.getAttribute('transform')).toBe('translate(-8 12)');
    expect(artwork.parentElement?.querySelector('[data-kiku-shimmer]')).not.toBeNull();
    expect(artwork.getAttribute('x')).toBe('270');
    expect(artwork.getAttribute('mask')).toBe(`url(#${container.querySelector('mask[width="1920"]')!.id})`);
    const copyBox = body.querySelector('foreignObject')!;
    expect(copyBox.getAttribute('x')).toBe('302');
    expect(copyBox.getAttribute('y')).toBe('382');
    expect(body.getAttribute('transform')).toBeNull();
  });

  it('paints transparent scene layers separately and preserves the outer composition transform', () => {
    const container = render(<KikuFrame config={{ ...DEFAULT_CONFIG, kikuSceneLayerOrder: 'frame,chat', kikuFrameOffsetX: 30, kikuChatOffsetY: -20 }}>chat-copy</KikuFrame>);
    const group = container.querySelector('[data-kiku-composition="frame"]')!;
    expect(group.getAttribute('transform')).toBe('translate(30 0)');
    const layers = directLayers(group);
    expect(ids(layers)).toEqual(['chat', 'frame']);
    expect(layers.every(layer => layer.getAttribute('data-kiku-layer-scope') === 'scene')).toBe(true);
    expect(layers[0].querySelector('foreignObject')?.getAttribute('y')).toBe('303');
    expect(layers[1].querySelector('.kiku-overlay-vector-artwork')).not.toBeNull();
    for (const mode of ['room', 'bubbles'] as const) {
      const nonVector = render(<KikuFrame config={{ ...DEFAULT_CONFIG, kikuSceneMode: mode }}>chat</KikuFrame>);
      expect(nonVector.querySelector('[data-kiku-layer-scope="scene"]')).toBeNull();
    }
  });

  it('keeps handles above every card paint layer and the selected rear target last', () => {
    const config = { ...DEFAULT_CONFIG, kikuCardLayerOrder: 'body,roleMarker,paw,nameplate' };
    const editor = { enabled: true, selectedTarget: 'nameplate' as const, onSelectTarget: () => {} };
    const container = render(<KikuMessage message={message} config={config} kikuEditor={editor} onUpdateConfig={() => {}}>Hi</KikuMessage>);
    const children = Array.from(container.querySelector('.kiku-message-vector')!.children);
    const paintIndices = children.flatMap((child, index) => child.hasAttribute('data-kiku-layer') ? [index] : []);
    const handleIndices = children.flatMap((child, index) => child.hasAttribute('data-kiku-edit-target') ? [index] : []);
    expect(paintIndices).toHaveLength(4);
    expect(handleIndices).toHaveLength(5);
    expect(Math.min(...handleIndices)).toBeGreaterThan(Math.max(...paintIndices));
    expect(children.at(-1)?.getAttribute('data-kiku-edit-target')).toBe('nameplate');
  });

  it('keeps the selected frame handle after the scene layers and the chat handle', () => {
    const editor = { enabled: true, selectedTarget: 'frame' as const, onSelectTarget: () => {} };
    const container = render(<KikuFrame config={DEFAULT_CONFIG} kikuEditor={editor} onUpdateConfig={() => {}}>chat</KikuFrame>);
    const children = Array.from(container.querySelector('[data-kiku-composition="frame"]')!.children);
    expect(children.map(child => child.getAttribute('data-kiku-layer') ?? child.getAttribute('data-kiku-edit-target'))).toEqual(['frame', 'chat', 'chat', 'frame']);
  });
});
