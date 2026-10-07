import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../types/chat';
import { normalizeOverlayConfig } from './normalizeOverlayConfig';
import { resolveEffectiveOverlayConfig } from './kikuPreset';
import { buildOverlayUrl } from './overlayUrl';
import { parseConfigFromSearch } from '../components/OverlayPage';
import { resolveEventLabelStyle, resolveTimestampStyle, resolveRepeatBadgeStyle } from './messageMetaStyle';

describe('metadata configuration boundaries', () => {
  it('bounds imported metadata dimensions, opacity and font weight', () => {
    expect(normalizeOverlayConfig({ eventLabelFontSize: 900, eventLabelFontWeight: 300,
      eventLabelOpacity: -1, eventLabelPaddingX: 100, eventLabelPaddingY: 100, eventLabelRadius: 100,
      eventLabelBorderWidth: 100, eventLabelTextStrokeWidth: 100, eventLabelGlowIntensity: 100,
      timestampFontSize: -1, timestampOpacity: 1000, repeatBadgeFontSize: 100, repeatBadgeBgOpacity: -3,
    })).toMatchObject({ eventLabelFontSize: 24, eventLabelFontWeight: 400, eventLabelOpacity: 0,
      eventLabelPaddingX: 20, eventLabelPaddingY: 12, eventLabelRadius: 24, eventLabelBorderWidth: 3,
      eventLabelTextStrokeWidth: 2, eventLabelGlowIntensity: 3, timestampFontSize: 8, timestampOpacity: 100,
      repeatBadgeFontSize: 20, repeatBadgeBgOpacity: 0 });
  });

  it('keeps CSS rgba colors and rejects invalid metadata colors', () => {
    expect(normalizeOverlayConfig({ eventLabelColor: 'rgba(1,2,3,0.8)', eventLabelBg: 'url(https://example.com)',
      repeatBadgeColor: '#abc', repeatBadgeBg: 'nonsense', eventLabelGlowColor: 'rgba(4,5,6,0.5)',
    })).toMatchObject({ eventLabelColor: 'rgba(1,2,3,0.8)', eventLabelBg: '#21182b',
      repeatBadgeColor: '#aabbcc', repeatBadgeBg: '#9146ff', eventLabelGlowColor: 'rgba(4,5,6,0.5)' });
  });

  it('caps event headings for Kiku without replacing user colors or opacity', () => {
    expect(resolveEffectiveOverlayConfig(normalizeOverlayConfig({ theme: 'kiku', eventLabelFontSize: 24,
      eventLabelPaddingX: 20, eventLabelPaddingY: 12, eventLabelColor: '#123456', eventLabelOpacity: 60,
    }))).toMatchObject({ eventLabelFontSize: 16, eventLabelPaddingX: 8, eventLabelPaddingY: 4,
      eventLabelColor: '#123456', eventLabelOpacity: 60 });
  });

  it('round-trips metadata through saved JSON and the overlay URL', () => {
    const config = normalizeOverlayConfig({ eventLabelFontSize: 14, eventLabelFontWeight: 700,
      eventLabelColor: '#112233', eventLabelOpacity: 80, eventLabelBg: 'rgba(4,5,6,0.8)', eventLabelBgOpacity: 60,
      eventLabelBorderColor: '#223344', eventLabelBorderWidth: 2, eventLabelTextStrokeWidth: 1,
      eventLabelTextStrokeColor: '#334455', eventLabelGlowIntensity: 2, eventLabelGlowColor: '#445566',
      eventLabelPaddingX: 8, eventLabelPaddingY: 3, eventLabelRadius: 9, timestampFontSize: 12,
      timestampOpacity: 95, timestampColor: '#556677', repeatBadgeFontSize: 13,
      repeatBadgeColor: '#667788', repeatBadgeBg: '#778899', repeatBadgeBgOpacity: 70 });
    expect(normalizeOverlayConfig(JSON.parse(JSON.stringify(config)))).toEqual(config);
    const url = new URL(buildOverlayUrl('https://example.com/index.html', config));
    expect(parseConfigFromSearch(url.search)).toEqual(config);
    expect(url.searchParams.get('eventLabelFontSize')).toBe('14');
  });
});

describe('independent metadata styles', () => {
  it('renders readable event defaults with explicit effects instead of inheriting body styles', () => {
    expect(resolveEventLabelStyle(DEFAULT_CONFIG)).toMatchObject({ color: '#ffffff', fontSize: 12,
      fontWeight: 800, opacity: 1, padding: '2px 6px', borderRadius: 6, lineHeight: 1.2,
      background: 'rgba(33,24,43,0.9)', border: '1px solid #b794d6', WebkitTextStroke: '0px transparent',
      textShadow: '0 1px 2px rgba(0,0,0,0.6)' });
  });

  it('honors custom label typography, color, outline and glow without hex assumptions', () => {
    const config = normalizeOverlayConfig({ eventLabelColor: 'rgba(1,2,3,0.9)', eventLabelFontSize: 15,
      eventLabelOpacity: 75, eventLabelBg: 'rgba(10,20,30,0.8)', eventLabelBgOpacity: 50,
      eventLabelTextStrokeWidth: 1.5, eventLabelTextStrokeColor: '#abcdef', eventLabelGlowIntensity: 2,
      eventLabelGlowColor: '#fedcba' });
    const style = resolveEventLabelStyle(config);
    expect(style).toMatchObject({ color: 'rgba(1,2,3,0.9)', fontSize: 15, opacity: 0.75,
      WebkitTextStroke: '1.5px #abcdef', paintOrder: 'stroke fill' });
    expect(style.background).toBe('color-mix(in srgb, rgba(10,20,30,0.8) 50%, transparent)');
    expect(style.textShadow).toContain('#fedcba');
  });

  it('keeps timestamps and counters independent of message text opacity and stroke', () => {
    const config = normalizeOverlayConfig({ messageTextOpacity: 20, messageTextStrokeWidth: 2,
      timestampFontSize: 14, timestampOpacity: 90, repeatBadgeFontSize: 15, repeatBadgeBgOpacity: 60 });
    expect(resolveTimestampStyle(config)).toMatchObject({ fontSize: 14, opacity: 0.9,
      WebkitTextStroke: '0px transparent', textShadow: 'none' });
    expect(resolveRepeatBadgeStyle(config)).toMatchObject({ fontSize: 15, opacity: 1, color: '#ffffff',
      background: 'rgba(145,70,255,0.6)', WebkitTextStroke: '0px transparent', textShadow: 'none' });
  });
});
