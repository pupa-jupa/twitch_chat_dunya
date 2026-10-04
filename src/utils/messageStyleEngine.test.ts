import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, type ChatMessage, type OverlayConfig } from '../types/chat';
import { parseConfigFromSearch } from '../components/OverlayPage';
import { applyMessageStylePreset, resolveBackgroundImageLayer, resolveMessageStyle } from './messageStyleEngine';

const baseMessage: ChatMessage = {
  id: 'msg_test',
  username: 'viewer',
  displayName: 'Viewer',
  color: '#00adee',
  message: 'Hello chat',
  badges: [],
  emotes: [],
  timestamp: 1_700_000_000_000,
  isSubscriber: false,
  isMod: false,
  isVip: false,
  isBroadcaster: false,
  isAction: false,
};

function makeConfig(overrides: Partial<OverlayConfig>): OverlayConfig {
  return { ...DEFAULT_CONFIG, ...overrides };
}

describe('message style engine', () => {
  it('resolves gradient background, text outline, and max-line clipping', () => {
    const config = makeConfig({
      bubbleBackgroundMode: 'gradient',
      messageGradientStart: '#112233',
      messageGradientEnd: '#445566',
      messageGradientAngle: 135,
      messageTextStrokeWidth: 2,
      messageTextStrokeColor: '#000000',
      messageMaxLines: 3,
    });

    const style = resolveMessageStyle(config, baseMessage);

    expect(style.bubbleStyle.background).toBe('linear-gradient(135deg, rgba(17,34,51,0.8), rgba(68,85,102,0.8))');
    expect(style.bodyStyle.WebkitTextStroke).toBe('2px #000000');
    expect(style.bodyStyle.display).toBe('-webkit-box');
    expect(style.bodyStyle.WebkitLineClamp).toBe(3);
  });

  it('applies configured bubble background in inline layout', () => {
    const config = makeConfig({
      layoutStyle: 'inline',
      bubbleBackgroundMode: 'glass',
      messageBg: '#ffffff',
      messageBgOpacity: 20,
      textColor: '#f8fafc',
      messageTextStrokeWidth: 1,
      messageTextStrokeColor: '#111111',
    });

    const style = resolveMessageStyle(config, baseMessage);

    expect(style.bubbleStyle.background).toBe('rgba(255,255,255,0.2)');
    expect(style.bodyStyle.color).toBe('#f8fafc');
    expect(style.bodyStyle.WebkitTextStroke).toBe('1px #111111');
  });

  it('keeps messages transparent only when background mode is none', () => {
    const config = makeConfig({
      layoutStyle: 'inline',
      bubbleBackgroundMode: 'none',
      messageBgOpacity: 80,
    });

    const style = resolveMessageStyle(config, baseMessage);

    expect(style.bubbleStyle.background).toBe('transparent');
  });

  it('applies curated presets without mutating the previous config object', () => {
    const initial = makeConfig({
      messageStylePreset: 'classic',
      messageBg: '#101010',
      messagePadding: 10,
    });

    const next = applyMessageStylePreset(initial, 'neonFrame');

    expect(next).not.toBe(initial);
    expect(next.messageStylePreset).toBe('neonFrame');
    expect(next.bubbleBackgroundMode).toBe('gradient');
    expect(next.messageBorderLeft).toBe(true);
    expect(initial.messageBg).toBe('#101010');
  });

  it('resolves username pill, high-contrast readability, patterns, and animated accents', () => {
    const config = makeConfig({
      usernamePill: true,
      usernamePillBg: '#000000',
      usernamePillOpacity: 50,
      usernameColorCorrection: 'boost',
      readabilityMode: 'highContrast',
      messagePattern: 'scanlines',
      bubbleBackgroundMode: 'gradient',
      animatedGradient: true,
      accentVariant: 'animated',
      accentColorSource: 'username',
    });

    const style = resolveMessageStyle(config, baseMessage);

    expect(style.usernameStyle.backgroundColor).toBe('rgba(0,0,0,0.5)');
    expect(style.bodyStyle.fontWeight).toBe('700');
    expect(style.bodyStyle.WebkitTextStroke).toBe('1px #000000');
    expect(style.bubbleClassName).toContain('message-pattern-scanlines');
    expect(style.bubbleClassName).toContain('message-gradient-animated');
    expect(style.bubbleClassName).toContain('message-accent-animated');
  });

  it('scopes username underline to the username token only', () => {
    const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');

    expect(css).toContain('.message-underline-username .chat-username-token');
    expect(css).not.toContain('.message-underline-username span:first-child');
  });

  it('exposes animated gradient duration as a CSS variable', () => {
    const config = makeConfig({
      bubbleBackgroundMode: 'gradient',
      animatedGradient: true,
      messageGradientSpeed: 14,
    });

    const style = resolveMessageStyle(config, baseMessage);

    expect((style.bubbleStyle as Record<string, unknown>)['--message-gradient-duration']).toBe('14s');
  });

  it('disables CSS animations for reduced motion instead of forcing a 1ms loop', () => {
    const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');

    expect(css).toContain('animation: none !important;');
    expect(css).not.toContain('animation-duration: 1ms !important;');
  });

  it('normalizes configured backgrounds for special card CSS layers', () => {
    expect(resolveBackgroundImageLayer('rgba(255,255,255,0.88)')).toBe(
      'linear-gradient(rgba(255,255,255,0.88), rgba(255,255,255,0.88))',
    );
    expect(resolveBackgroundImageLayer('linear-gradient(90deg, red, blue)')).toBe(
      'linear-gradient(90deg, red, blue)',
    );
  });
});

describe('overlay URL config parsing', () => {
  it('parses new visual params and existing special-effect toggles', () => {
    const config = parseConfigFromSearch(
      '?messageStylePreset=glassRibbon' +
        '&bubbleBackgroundMode=gradient' +
        '&messageGradientStart=%23112233' +
        '&messageGradientEnd=%23445566' +
        '&messageGradientAngle=145' +
        '&messageGradientSpeed=18' +
        '&messageTextStrokeWidth=2' +
        '&messageTextStrokeColor=%23000000' +
        '&messageMaxLines=2' +
        '&usernameFontSize=18' +
        '&usernameFontWeight=800' +
        '&usernameTextTransform=uppercase' +
        '&enableSubStyles=false' +
        '&enableModStyles=false' +
        '&enableBroadcasterStyle=false' +
        '&enableBitsStyles=false' +
        '&enableShimmer=false',
    );

    expect(config.messageStylePreset).toBe('glassRibbon');
    expect(config.bubbleBackgroundMode).toBe('gradient');
    expect(config.messageGradientStart).toBe('#112233');
    expect(config.messageGradientEnd).toBe('#445566');
    expect(config.messageGradientAngle).toBe(145);
    expect(config.messageGradientSpeed).toBe(18);
    expect(config.messageTextStrokeWidth).toBe(2);
    expect(config.messageMaxLines).toBe(2);
    expect(config.usernameFontSize).toBe(18);
    expect(config.usernameFontWeight).toBe('800');
    expect(config.usernameTextTransform).toBe('uppercase');
    expect(config.enableSubStyles).toBe(false);
    expect(config.enableModStyles).toBe(false);
    expect(config.enableBroadcasterStyle).toBe(false);
    expect(config.enableBitsStyles).toBe(false);
    expect(config.enableShimmer).toBe(false);
  });
});

describe('whiteGlow shadow and kawaii SMS mechanics', () => {
  it('resolves whiteGlow shadow to a white rgba box-shadow string', () => {
    const config = makeConfig({
      bubbleBackgroundMode: 'solid',
      messageShadow: 'whiteGlow',
    });
    const style = resolveMessageStyle(config, baseMessage);
    expect(style.bubbleStyle.boxShadow).toContain('rgba(255,255,255');
  });

  it('resolves deep shadow to a dark primary rgba box-shadow', () => {
    const config = makeConfig({
      bubbleBackgroundMode: 'solid',
      messageShadow: 'deep',
    });
    const style = resolveMessageStyle(config, baseMessage);
    // Primary shadow must be dark
    expect(style.bubbleStyle.boxShadow).toContain('rgba(0,0,0,0.34)');
    // whiteGlow-style OUTER glow must NOT appear in deep mode
    expect(style.bubbleStyle.boxShadow).not.toContain('rgba(255,255,255,0.70)');
  });

  it('DEFAULT_CONFIG has enableMessageTilt set to false', () => {
    expect(DEFAULT_CONFIG.enableMessageTilt).toBe(false);
  });

  it('DEFAULT_CONFIG has enableMessageTilt field (not undefined)', () => {
    expect('enableMessageTilt' in DEFAULT_CONFIG).toBe(true);
  });
});

describe('overlay URL config round-trip — SMS fields', () => {
  it('parses enableMessageTilt=true from URL string', () => {
    const config = parseConfigFromSearch('?enableMessageTilt=true');
    expect(config.enableMessageTilt).toBe(true);
  });

  it('parses messageShadow=whiteGlow from URL string', () => {
    const config = parseConfigFromSearch('?messageShadow=whiteGlow');
    expect(config.messageShadow).toBe('whiteGlow');
  });

  it('parses layoutTemplate=smsBubble from URL string', () => {
    const config = parseConfigFromSearch('?layoutTemplate=smsBubble');
    expect(config.layoutTemplate).toBe('smsBubble');
  });

  it('parses messageDecorationOffsetX from URL string', () => {
    const config = parseConfigFromSearch('?messageDecorationOffsetX=42');
    expect(config.messageDecorationOffsetX).toBe(42);
  });

  it('parses messageDecorationOffsetY from URL string', () => {
    const config = parseConfigFromSearch('?messageDecorationOffsetY=-15');
    expect(config.messageDecorationOffsetY).toBe(-15);
  });
});
