// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG, type ChatMessage } from '../types/chat';
import { KikuMessage, splitKikuMessageText } from './KikuMessage';

const message: ChatMessage = { id: 'body-layout', username: 'viewer', displayName: 'Viewer', color: '#fff', message: 'Hi', badges: [], emotes: [], timestamp: 1, isSubscriber: false, isMod: false, isVip: false, isBroadcaster: false, isAction: false };
const roots: Root[] = [];
afterEach(() => { for (const root of roots.splice(0)) act(() => root.unmount()); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('Kiku natural body sizing', () => {
  it('keeps the three-line split and preserves full Unicode text and word boundaries', () => {
    expect(splitKikuMessageText('x'.repeat(120))).toEqual(['x'.repeat(90), 'x'.repeat(30)]);
    const text = '😀 alpha '.repeat(20);
    const chunks = splitKikuMessageText(text, 18);
    expect(chunks.join('')).toBe(text);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every(chunk => !/^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/u.test(chunk))).toBe(true);
    expect(chunks.slice(0, -1).every(chunk => /\s$/u.test(chunk))).toBe(true);
  });

  it('separates metadata from copy opacity and stroke, and predicts room for a multiline heading', () => {
    const container = document.createElement('div');
    container.innerHTML = renderToStaticMarkup(<KikuMessage message={{ ...message, message: 'x'.repeat(65) }} config={{ ...DEFAULT_CONFIG, fontSize: 18, messageTextOpacity: 20, messageTextStrokeWidth: 2, eventLabelFontSize: 16, eventLabelPaddingX: 8, eventLabelPaddingY: 4, eventLabelBorderWidth: 3, timestampFontSize: 20, repeatBadgeFontSize: 20 }} event={<span>Легендарный меценат подарил десять тысяч подписок каналу</span>} timestamp={<span data-test-time>18:30</span>} spamBadge={<span data-test-count>x20</span>}>full message</KikuMessage>);
    const copy = container.querySelector('.kiku-message-copy')!;
    expect(copy.querySelector('[data-test-time]')).toBeNull();
    expect(copy.querySelector('[data-test-count]')).toBeNull();
    const footer = container.querySelector('.kiku-message-footer')!;
    expect(footer).not.toBeNull();
    expect(footer.textContent).toContain('18:30');
    expect((footer as HTMLElement).style.opacity).toBe('1');
    expect((footer as HTMLElement).style.webkitTextStroke).toBe('0px transparent');
    expect(Number(container.querySelector('[data-kiku-layer="body"] foreignObject')?.getAttribute('height'))).toBeGreaterThan(79);
  });

  it('grows and shrinks from the natural wrapper without stretching the top cap or clipping the tail', () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    let naturalHeight = 150;
    let notify: ResizeObserverCallback | undefined;
    let observed: Element | undefined;
    let disconnected = false;
    vi.stubGlobal('ResizeObserver', class { constructor(callback: ResizeObserverCallback) { notify = callback; } observe(element: Element) { observed = element; } disconnect() { disconnected = true; } });
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) { return this.classList.contains('kiku-message-content') ? naturalHeight : 0; });
    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container); roots.push(root);
    const measuredHeights: number[] = [];
    act(() => root.render(<KikuMessage message={message} config={DEFAULT_CONFIG}
      onLayoutChange={() => measuredHeights.push(Number(container.querySelector('[data-kiku-layer="body"] foreignObject')?.getAttribute('height')))}
      kikuEditor={{ enabled: true, selectedTarget: 'body', onSelectTarget: () => {} }} onUpdateConfig={() => {}}>Hi</KikuMessage>));
    expect(observed?.classList.contains('kiku-message-content')).toBe(true);
    expect(Number(container.querySelector('[data-kiku-layer="body"] foreignObject')?.getAttribute('height'))).toBe(155);
    expect(measuredHeights).toEqual([155]);
    expect(container.querySelector('[data-kiku-edit-target="body"] > rect')?.getAttribute('height')).toBe('155');
    const svg = container.querySelector('.kiku-message-vector')!;
    const scale = Number(container.querySelector('[data-kiku-body-lower-art]')?.getAttribute('data-kiku-scale-y'));
    const viewBoxHeight = Number(svg.getAttribute('viewBox')?.split(' ')[3]);
    expect(scale).toBeCloseTo(3.974358974, 6);
    expect(viewBoxHeight).toBe(298);
    expect(container.querySelector('[data-kiku-body-top-cap]')?.getAttribute('transform')).toBeNull();
    naturalHeight = 20;
    act(() => notify?.([], {} as ResizeObserver));
    expect(Number(container.querySelector('[data-kiku-layer="body"] foreignObject')?.getAttribute('height'))).toBe(39);
    expect(container.querySelector('[data-kiku-edit-target="body"] > rect')?.getAttribute('height')).toBe('39');
    expect(svg.getAttribute('viewBox')).toBe('270 323 430 110');
    expect(measuredHeights).toEqual([155, 39]);
    expect(container.querySelector('[data-kiku-body-lower-art]')).toBeNull();
    act(() => root.unmount()); roots.pop();
    expect(disconnected).toBe(true);
    container.remove();
  });
});
