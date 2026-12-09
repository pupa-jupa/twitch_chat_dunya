// Chromium's GURL IPC serialization rejects URLs longer than 2 Mi characters.
// Check the serialized href (including percent-encoding), not the raw asset or JSON size.
export const exceedsOverlayNavigationLimit = (href: string): boolean => href.length > 2 * 1024 * 1024;

export function buildOverlayUrl(currentHref: string, config: Readonly<object>): string {
  const url = new URL(currentHref);
  url.search = '';
  url.hash = '';
  const params = new URLSearchParams();

  Object.entries(config).forEach(([key, value]) => {
    if (value !== undefined && value !== null) params.set(key, String(value));
  });
  params.set('mode', 'overlay');
  url.search = params.toString();

  return url.href;
}
