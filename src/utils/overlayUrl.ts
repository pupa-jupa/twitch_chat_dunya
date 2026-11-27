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
