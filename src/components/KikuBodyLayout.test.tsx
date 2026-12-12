// @vitest-environment jsdom
import { act, Profiler } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG, type ChatMessage } from '../types/chat';
import { KikuMessage, splitKikuMessageText } from './KikuMessage';
import { sanitizeMessageText } from '../utils/overlayConfigTools';

const message: ChatMessage = { id: 'body-layout', username: 'viewer', displayName: 'Viewer', color: '#fff', message: 'Hi', badges: [], emotes: [], timestamp: 1, isSubscriber: false, isMod: false, isVip: false, isBroadcaster: false, isAction: false };
const roots: Root[] = [];
afterEach(() => { for (const root of roots.splice(0)) act(() => root.unmount()); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('Kiku natural body sizing', () => {
  it('commits a fitting card once and still follows later growth and shrinkage', () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    const phases: string[] = [];
    const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(18);
    let resized: () => void;
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: () => void) { resized = callback; }
      observe() {}
      disconnect() {}
    });
    const container = document.createElement('div');
    const root = createRoot(container); roots.push(root);
    act(() => root.render(<Profiler id="card" onRender={(_, phase) => phases.push(phase)}>
      <KikuMessage message={message} config={{ ...DEFAULT_CONFIG, fontSize: 14.5, messageTextStrokeWidth: 0 }}>Hi</KikuMessage>
    </Profiler>));
    const body = () => container.querySelector('[data-kiku-layer="body"] foreignObject')?.getAttribute('height');
    expect(body()).toBe('39');
    expect(phases).toEqual(['mount']);
    height.mockReturnValue(60);
    act(() => resized());
    expect(body()).toBe('65');
    height.mockReturnValue(18);
    act(() => resized());
    expect(body()).toBe('39');
  });
  it.each(['👩‍💻', '🇺🇦', 'e\u0301', 'а\u0483', 'а\u0489', '👍🏽', '❤️'])('keeps %s intact at the card boundary', cluster => {
    const prefix = 'x'.repeat(88);
    expect(splitKikuMessageText(prefix + cluster)).toEqual([prefix, cluster]);
  });
  it('bounds continuation cards for expanded links without discarding the tail', () => {
    const text = sanitizeMessageText('1 ' + 'http://x '.repeat(55), {
      ...DEFAULT_CONFIG, linkHandling: 'replace', linkReplacement: 'x'.repeat(1000),
    });
    expect(text).toHaveLength(55057);
    const parts = splitKikuMessageText(text);
    expect(parts.join('')).toBe(text);
    expect(parts.length).toBeLessThanOrEqual(32);
  });

  it('keeps the three-line split and preserves full Unicode text and word boundaries', () => {
    expect(splitKikuMessageText('x'.repeat(120))).toEqual(['x'.repeat(90), 'x'.repeat(30)]);
    const text = '😀 alpha '.repeat(20);
    const chunks = splitKikuMessageText(text, 18);
    expect(chunks.join('')).toBe(text);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every(chunk => !/^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/u.test(chunk))).toBe(true);
    expect(chunks.slice(0, -1).every(chunk => /\s$/u.test(chunk))).toBe(true);
  });

  it.each([
    ['first\r\nsecond\r\nthird\r\nfourth', ['first\r\nsecond\r\n', 'third\r\nfourth']],
    ['x'.repeat(89) + '\r\n😀', ['x'.repeat(89) + '\r', '\n😀']],
    ['😀\t' + 'x'.repeat(91), ['😀\t', 'x'.repeat(90), 'x']],
    ['\t' + 'x'.repeat(90), ['\t' + 'x'.repeat(89), 'x']],
    ['x'.repeat(90) + '\ry', ['x'.repeat(90), '\ry']],
  ])('preserves exact split offsets around line breaks, whitespace, and surrogate pairs', (text, chunks) => {
    expect(splitKikuMessageText(text)).toEqual(chunks);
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

  it('keeps one body observer across paint and geometry settings and measures font changes synchronously', () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    const observe = vi.fn();
    const disconnect = vi.fn();
    vi.stubGlobal('ResizeObserver', class { observe = observe; disconnect = disconnect; });
    const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(70);
    const container = document.createElement('div');
    const root = createRoot(container); roots.push(root);
    const render = (config: typeof DEFAULT_CONFIG) => {
      act(() => root.render(<KikuMessage message={message} config={config}>Hi</KikuMessage>));
    };
    const measured = () => Number(container.querySelector('[data-kiku-layer="body"] foreignObject')?.getAttribute('height'));
    render(DEFAULT_CONFIG);
    expect(measured()).toBe(75);
    height.mockClear();
    render({ ...DEFAULT_CONFIG, hideAfter: 0, textColor: '#ff0000' });
    expect(height).not.toHaveBeenCalled();
    height.mockReturnValue(90);
    render({ ...DEFAULT_CONFIG, fontSize: 18 });
    expect(measured()).toBe(95);
    expect(observe).toHaveBeenCalledOnce();
    expect(disconnect).not.toHaveBeenCalled();
  });

  it('defers geometry reads while hidden and measures the current body when shown', () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    let notify: ResizeObserverCallback | undefined;
    const observe = vi.fn();
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: ResizeObserverCallback) { notify = callback; }
      observe = observe;
      disconnect() {}
    });
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(90);
    const container = document.createElement('div');
    const root = createRoot(container); roots.push(root);
    const render = (config: typeof DEFAULT_CONFIG, documentVisible: boolean) => {
      act(() => root.render(<KikuMessage message={message} config={config} documentVisible={documentVisible}>Hi</KikuMessage>));
    };
    render(DEFAULT_CONFIG, false);
    render({ ...DEFAULT_CONFIG, fontSize: 18 }, false);
    act(() => notify?.([], {} as ResizeObserver));
    expect(height).not.toHaveBeenCalled();
    visibility.mockReturnValue('visible');
    render({ ...DEFAULT_CONFIG, fontSize: 18 }, true);
    expect(Number(container.querySelector('[data-kiku-layer="body"] foreignObject')?.getAttribute('height'))).toBe(95);
    expect(observe).toHaveBeenCalledOnce();
  });
});
