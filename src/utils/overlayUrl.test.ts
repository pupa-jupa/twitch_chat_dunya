import { describe, expect, it } from 'vitest';
import { buildOverlayUrl, exceedsOverlayNavigationLimit } from './overlayUrl';
import { parseConfigFromSearch } from '../components/OverlayPage';
import { VISUAL_ASSET_PACKS } from './chatSkinAssets';

describe('overlay URL builder', () => {
  it.each(Object.keys(VISUAL_ASSET_PACKS))('reconstructs %s from its name and preserves overrides', pack => {
    const config = parseConfigFromSearch('?visualAssetPack=' + pack);
    const url = new URL(buildOverlayUrl('file:///chat.html', config));
    for (const key of ['bubbleSkinCustomUrl', 'messageDecorationCustomUrl', 'chatFrameDecorationCustomUrl'] as const) {
      if (config[key]) expect(url.searchParams.has(key)).toBe(false);
    }
    expect(parseConfigFromSearch(url.search)).toEqual(config);
    const edited = { ...config, bubbleSkinCustomUrl: 'custom + %20.png', chatFrameDecorationCustomUrl: '' };
    const custom = new URL(buildOverlayUrl('https://example.com/', edited));
    expect(custom.searchParams.get('bubbleSkinCustomUrl')).toBe('custom + %20.png');
    expect(custom.searchParams.get('chatFrameDecorationCustomUrl')).toBe('');
    expect(parseConfigFromSearch(custom.search)).toEqual(edited);
  });

  it('preserves an HTTP entry point while replacing search and hash', () => {
    const result = buildOverlayUrl(
      'http://127.0.0.1:5173/app/index.html?stale=true#configurator',
      { channel: 'garden chat', fontSize: 17, showBadges: true },
    );
    const url = new URL(result);

    expect(url.origin).toBe('http://127.0.0.1:5173');
    expect(url.pathname).toBe('/app/index.html');
    expect(url.hash).toBe('');
    expect(url.searchParams.get('stale')).toBeNull();
    expect(url.searchParams.get('channel')).toBe('garden chat');
    expect(url.searchParams.get('fontSize')).toBe('17');
    expect(url.searchParams.get('showBadges')).toBe('true');
    expect(url.searchParams.get('mode')).toBe('overlay');
  });

  it('creates a valid Windows file URL without a null origin prefix', () => {
    const result = buildOverlayUrl(
      'file:///C:/OBS/Twitch%20Chat/dist/index.html?stale=true#configurator',
      { theme: 'kiku', kikuSceneMode: 'room', textColor: '#abcdef' },
    );
    const url = new URL(result);

    expect(result).toMatch(/^file:\/\/\/C:\/OBS\/Twitch%20Chat\/dist\/index\.html\?/u);
    expect(result).not.toContain('null/');
    expect(url.protocol).toBe('file:');
    expect(url.searchParams.get('stale')).toBeNull();
    expect(url.searchParams.get('theme')).toBe('kiku');
    expect(url.searchParams.get('kikuSceneMode')).toBe('room');
    expect(url.searchParams.get('textColor')).toBe('#abcdef');
    expect(url.searchParams.get('mode')).toBe('overlay');
  });

  it('skips absent values and preserves HTTPS URLs', () => {
    const result = buildOverlayUrl('https://example.com/overlay#old', {
      channel: 'streamer',
      omitted: undefined,
      empty: null,
    });
    const url = new URL(result);

    expect(url.protocol).toBe('https:');
    expect(url.searchParams.get('channel')).toBe('streamer');
    expect(url.searchParams.has('omitted')).toBe(false);
    expect(url.searchParams.has('empty')).toBe(false);
  });

  it('preserves parameter order and encoding while forcing overlay mode', () => {
    const asset = 'data:image/webp;base64,' + 'a5M+/G'.repeat(50_000);
    const href = 'file:///C:/OBS/Twitch%20Chat/index.html';
    const actual = buildOverlayUrl(href + '?discard=old#old', {
      channel: 'чат + ~', mode: 'editor', asset, empty: '', flag: false, absent: null,
    });

    expect(actual).toBe(`${href}?channel=%D1%87%D0%B0%D1%82+%2B+%7E&mode=overlay&asset=${encodeURIComponent(asset)}&empty=&flag=false`);
    expect(new URL(actual).searchParams.get('asset')).toBe(asset);
  });
});

it.each([-1, 0, 1])('checks the final serialized navigation limit with offset %i', offset => {
  const base = 'file:///tmp/чат/index.html';
  const empty = buildOverlayUrl(base, { image: 'Ж+' });
  const url = buildOverlayUrl(base, { image: 'Ж+' + 'a'.repeat(2 * 1024 * 1024 + offset - empty.length) });
  expect(url.length).toBe(2 * 1024 * 1024 + offset);
  expect(exceedsOverlayNavigationLimit(url)).toBe(offset > 0);
});
