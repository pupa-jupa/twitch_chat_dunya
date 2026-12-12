import type { OverlayConfig } from '../types/chat';
import { VISUAL_ASSET_PACKS } from './chatSkinAssets';

// Chromium's GURL IPC serialization rejects URLs longer than 2 Mi characters.
// Check the serialized href (including percent-encoding), not the raw asset or JSON size.
export const exceedsOverlayNavigationLimit = (href: string): boolean => href.length > 2 * 1024 * 1024;

export function bundledAssets(config: Readonly<object>) {
  const { visualAssetPack } = config as Partial<OverlayConfig>;
  return visualAssetPack && visualAssetPack !== 'none' && Object.prototype.propertyIsEnumerable.call(config, 'visualAssetPack')
    ? VISUAL_ASSET_PACKS[visualAssetPack] : undefined;
}

export function buildOverlayUrl(currentHref: string, config: Readonly<object>): string {
  const url = new URL(currentHref);
  url.hash = '';
  const params = new URLSearchParams();
  const pack = bundledAssets(config);
  for (const [key, value] of Object.entries(config)) {
    if (value === undefined || value === null) continue;
    if (pack && key.endsWith('CustomUrl') && value === pack[key as keyof OverlayConfig]) continue;
    params.append(key, String(value));
  }
  params.set('mode', 'overlay');
  url.search = params.toString();

  return url.href;
}
