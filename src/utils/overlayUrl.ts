export function buildOverlayUrl(currentHref: string, config: Readonly<object>): string {
  const url = new URL(currentHref);
  url.search = '';
  url.hash = '';

  Object.entries(config).forEach(([key, value]) => {
    if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
  });
  url.searchParams.set('mode', 'overlay');

  return url.href;
}
