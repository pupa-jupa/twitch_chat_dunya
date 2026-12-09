// @vitest-environment jsdom
import { StrictMode, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG, type OverlayConfig } from '../types/chat';
import { buildOverlayUrl } from '../utils/overlayUrl';
import { useObsLinkView } from './useObsLinkView';

const large = 'data:image/png;base64,' + 'b+c/%'.repeat(2400);
const route = 'https://example.test/some&messageBorderRadius=not-query/index.html?old=42#fragment';
const start = { ...DEFAULT_CONFIG, chatFrameDecorationCustomUrl: large };
let host: HTMLDivElement, root: Root;
function View({ config, base }: { config: OverlayConfig; base: string }) {
  const link = useObsLinkView(base, config);
  return <><input readOnly ref={link.input} /><span ref={link.prefix} /></>;
}
beforeEach(() => { vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); host = document.createElement('div'); document.body.append(host); root = createRoot(host); });
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
async function paint(config: OverlayConfig, base = route) {
  await act(async () => root.render(<StrictMode><View base={base} config={config} /></StrictMode>));
  const el = host.querySelector('input')!, href = buildOverlayUrl(base, config); expect(el.value).toBe(href);
  expect(host.querySelector('span')!.textContent).toBe(href.length > 8192 ? href.slice(0, 256) + '…' : '');
  expect(el.hasAttribute('data-long-obs-url')).toBe(href.length > 8192); return el;
}
it('writes the actual readonly value, including the first query key and encoded exponent, even for ABA', async () => {
  const { fontSize, ...rest } = start; const reordered = { fontSize, ...rest };
  const el = await paint(reordered); const native = vi.spyOn(el, 'setRangeText');
  for (const val of [1, 10, 1, 1e21, -0, 13.5, 1]) {
    expect(await paint({ ...reordered, fontSize: val })).toBe(el); expect(el.selectionStart).toBe(el.value.length);
  }
  expect(native).toHaveBeenCalledTimes(7); expect(el.value).toContain('?fontSize=1&');
});
it('rebuilds when multiple keys, asset, previously owned URL base, key order or focus changes', async () => {
  const el = await paint(start); const native = vi.spyOn(el, 'setRangeText');
  let latest = { ...start, fontSize: 15, messageBorderRadius: 21 }; await paint(latest); expect(native).not.toHaveBeenCalled();
  await paint({ ...latest, chatFrameDecorationCustomUrl: large + 'other' });
  const otherBase = 'file:///tmp/new%20folder/app.html?x=1#old'; await paint(latest, otherBase);
  const { fontSize, ...rest } = latest; latest = { fontSize, ...rest }; await paint(latest, otherBase);
  el.focus(); el.select(); await paint({ ...latest, fontSize: 18 }, otherBase); expect(document.activeElement).toBe(el);
  expect(el.selectionStart).toBe(el.value.length); expect(native).not.toHaveBeenCalled();
  el.blur(); await paint({ ...latest, fontSize: 19 }, otherBase); expect(native).toHaveBeenCalledTimes(1);
});
it('releases huge presentation after removing assets and keeps content escaped', async () => {
  const el = await paint(start); const newer = { ...start, fontSize: 19, channel: 'и + % \uD800' };
  expect(el.value).toBe(buildOverlayUrl(route, start));
  await paint(newer); await paint({ ...newer, chatFrameDecorationCustomUrl: '' });
});
