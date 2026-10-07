import type { ComponentType } from 'react';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, type ChatMessage } from '../types/chat';
import { applyThemePreset, resolveEffectiveOverlayConfig } from '../utils/overlayConfigTools';
import { ChatOverlay } from './ChatOverlay';
import * as chatOverlayModule from './ChatOverlay';
import * as kikuMessageModule from './KikuMessage';
import { OverlayPage } from './OverlayPage';
import * as configuratorModule from './ConfiguratorV2';
import * as chatMessageModule from './ChatMessage';

const message: ChatMessage = {
  id: 'kiku-message',
  username: 'garden_viewer',
  displayName: 'GardenViewer',
  color: '#50a878',
  message: 'A long pastel message for the Kiku garden chat.',
  badges: [{ type: 'moderator', version: '1' }],
  emotes: [],
  timestamp: 1_700_000_000_000,
  isSubscriber: false,
  isMod: true,
  isVip: false,
  isBroadcaster: false,
  isAction: false,
};

function kikuConfig() {
  return resolveEffectiveOverlayConfig(applyThemePreset(DEFAULT_CONFIG, 'kiku'));
}

function selectTemplate(text: string): 1 | 2 | 3 {
  const select = (kikuMessageModule as unknown as {
    selectKikuMessageTemplate?: (value: string) => 1 | 2 | 3;
  }).selectKikuMessageTemplate;

  expect(select).toBeDefined();
  return select!(text);
}

function selectRoleMarker(value: ChatMessage): 'viewer' | 'moderator' | 'vip' {
  const select = (kikuMessageModule as unknown as {
    selectKikuRoleMarker?: (message: ChatMessage) => 'viewer' | 'moderator' | 'vip';
  }).selectKikuRoleMarker;

  expect(select).toBeDefined();
  return select!(value);
}

function splitMessage(text: string): string[] {
  const split = (kikuMessageModule as unknown as {
    splitKikuMessageText?: (message: string, fontSize?: number) => string[];
  }).splitKikuMessageText;

  expect(split).toBeDefined();
  return split!(text);
}

describe('Kiku live chat rendering', () => {
  it('renders the cat frame and a dynamic decorated message', () => {
    const html = renderToStaticMarkup(
      <ChatOverlay config={kikuConfig()} isPreview externalMessages={[message]} />,
    );

    expect(html).toContain('data-kiku-frame="transparent"');
    expect(html).toContain('class="kiku-message kiku-message--moderator"');
    expect(html).toContain('class="kiku-nameplate"');
    expect(html).toContain('GardenViewer');
    expect(html).toContain('A long pastel message for the Kiku garden chat.');
    expect(html).toContain('data-kiku-role-marker="moderator"');
    expect(html).not.toContain('alt="moderator"');
    expect(html).not.toContain('3267646d-33f0-4b17-b3df-f923a41db1d0');
    expect(html).toContain('aria-label="Original Kiku chat overlay"');
    expect(html).toContain('class="kiku-overlay-vector"');
    expect(html).toContain('class="kiku-overlay-vector-artwork"');
    expect(html).toContain('<image class="kiku-overlay-vector-artwork" href="data:image/svg+xml,');
    expect(html).toContain('<foreignObject x="270" y="323" width="430" height="454"');
    expect(html).toContain('class="kiku-message-vector"');
    expect(html).toContain('viewBox="270 442 430 128"');
    expect(html).toContain('class="kiku-message-vector-artwork"');
    expect(html).toContain('<image class="kiku-message-vector-artwork" href="data:image/svg+xml,');
    expect(html).not.toContain('class="kiku-message-vector-sprite"');
    expect(html).not.toContain('id="kiku-message-artwork"');
    expect(html).not.toContain('id="kiku-overlay-artwork"');
    expect(html).not.toMatch(/<use\b/u);
    expect(html).not.toContain('class="kiku-message-bubble"');
    expect(html).not.toContain('class="kiku-message-decoration"');
  });

  it('applies safe Kiku text sizing and colors without changing the Illustrator cards', () => {
    const html = renderToStaticMarkup(
      <ChatOverlay
        config={{
          ...kikuConfig(),
          fontSize: 17,
          usernameFontSize: 9,
          emoteSize: 22,
          textColor: '#345678',
          customUsernameColor: '#876543',
        }}
        isPreview
        externalMessages={[message]}
      />,
    );

    expect(html).toContain('--kiku-text-size:17px');
    expect(html).toContain('--kiku-name-size:9px');
    expect(html).toContain('--kiku-emote-size:22px');
    expect(html).toContain('--kiku-text-color:#345678');
    expect(html).toContain('--kiku-name-color:#876543');
  });

  it('uses the one-line artist template for short messages', () => {
    expect(selectTemplate('Hey there, chat!!!!')).toBe(1);
  });

  it('uses the two-line artist template before text reaches three lines', () => {
    expect(selectTemplate('A long pastel message for the Kiku garden chat.')).toBe(2);
  });

  it('caps long messages at the three-line artist template', () => {
    expect(selectTemplate("You're my favorite VTuber!! I'm so glad you started a stream!! What are we going to do today?")).toBe(3);
  });

  it('maps chat roles to the heart, sword, and diamond markers from Illustrator', () => {
    const viewer = { ...message, isMod: false, badges: [] };
    expect(selectRoleMarker(viewer)).toBe('viewer');
    expect(selectRoleMarker({ ...viewer, isSubscriber: true })).toBe('viewer');
    expect(selectRoleMarker({ ...viewer, isMod: true })).toBe('moderator');
    expect(selectRoleMarker({ ...viewer, isBroadcaster: true })).toBe('moderator');
    expect(selectRoleMarker({ ...viewer, isVip: true })).toBe('vip');
  });

  it('keeps the entire Illustrator card visible while replacing its role-marker crop', () => {
    const html = renderToStaticMarkup(
      <ChatOverlay config={kikuConfig()} isPreview externalMessages={[message]} />,
    );

    expect(html).toContain('x="0" y="0" width="1920" height="1080" maskUnits="userSpaceOnUse"');
  });

  it('paginates long text across complete Illustrator cards without losing content', () => {
    const text = 'x'.repeat(120);
    expect(splitMessage(text)).toEqual(['x'.repeat(90), 'x'.repeat(30)]);
  });

  it('starts continuation cards on a word boundary when whitespace is available', () => {
    const text = 'alpha '.repeat(30);
    const chunks = splitMessage(text);

    expect(chunks.join('')).toBe(text);
    expect(chunks.slice(0, -1).every(chunk => /\s$/u.test(chunk))).toBe(true);
  });

  it('places room mode inside the exact 16:9 artist stage', () => {
    const config = kikuConfig();
    const html = renderToStaticMarkup(
      <OverlayPage config={{ ...config, kikuSceneMode: 'room' }} />,
    );

    expect(html).toContain('data-kiku-stage="room"');
    expect(html).toContain('class="kiku-room-canvas"');
    expect(html).toContain('class="kiku-room-chat-slot"');
    expect(html).toContain('kiku-room.webp');
  });

  it('renders only Kiku message cards in the compact bubbles scene', () => {
    const config = kikuConfig();
    const html = renderToStaticMarkup(
      <OverlayPage
        config={{ ...config, kikuSceneMode: 'bubbles' } as typeof config}
      />,
    );

    expect(html).toContain('data-kiku-stage="bubbles"');
    expect(html).toContain('class="kiku-bubbles-canvas"');
    expect(html).toContain('data-kiku-frame="bubbles"');
    expect(html).toContain('class="kiku-message-list"');
    expect(html).not.toContain('class="kiku-room-canvas"');
    expect(html).not.toContain('class="kiku-overlay-vector"');
    expect(html).not.toContain('aria-label="Original Kiku chat overlay"');
    expect(html).not.toContain('kiku-room.webp');
  });

  it('keeps the transparent frame proportional and honors its OBS anchor', () => {
    const config = kikuConfig();
    const html = renderToStaticMarkup(
      <OverlayPage config={{ ...config, chatAnchor: 'bottom-right', safeAreaX: 18, safeAreaY: 12 }} />,
    );

    expect(html).toContain('data-kiku-stage="transparent"');
    expect(html).toContain('data-kiku-anchor="bottom-right"');
    expect(html).toContain('class="kiku-transparent-canvas"');
    expect(html).toContain('padding:12px 18px');
    expect(html).toContain('preserveAspectRatio="xMaxYMax meet"');
  });

  it('offers Kiku as a new theme without replacing Kawaii', () => {
    const options = (configuratorModule as unknown as {
      CONFIGURATOR_THEME_OPTIONS?: Array<{ value: string; label: string }>;
    }).CONFIGURATOR_THEME_OPTIONS;

    expect(options).toBeDefined();
    expect(options!).toContainEqual({ value: 'kiku', label: 'Kiku' });
    expect(options!).toContainEqual({ value: 'kawaii', label: 'Kawaii' });
  });

  it('keeps the useful Kiku size and color controls available in the configurator', () => {
    const KikuSettings = (configuratorModule as unknown as {
      KikuSettings?: ComponentType<{
        config: ReturnType<typeof kikuConfig>;
        onUpdate: (key: keyof ReturnType<typeof kikuConfig>, value: unknown) => void;
        onSceneModeChange: (mode: 'transparent' | 'room' | 'bubbles') => void;
      }>;
    }).KikuSettings;

    expect(KikuSettings).toBeDefined();
    if (!KikuSettings) throw new Error('KikuSettings is not exported');
    const Settings = KikuSettings;
    const html = renderToStaticMarkup(
      <Settings config={kikuConfig()} onUpdate={() => undefined} onSceneModeChange={() => undefined} />,
    );

    expect(html).toContain('Размер текста');
    expect(html).toContain('Размер имени');
    expect(html.includes('Размер эмоутов')).toBe(true);
    expect(html).toContain('Цвет текста');
    expect(html).toContain('Цвет имени');
    expect(html).toContain('Ширина плашки имени');
    expect(html).toContain('Только баблы');
    const nameSizeInput = html.match(/<input\b[^>]*type="range"[^>]*min="6"[^>]*max="18"[^>]*step="0\.25"[^>]*>/u)?.[0];
    expect(nameSizeInput).toBeDefined();
    expect(nameSizeInput).toContain('value="7.75"');
    expect(nameSizeInput).toContain('aria-labelledby=');
    expect(html).toContain('min="60"');
    expect(html).toContain('max="180"');
    expect(html.includes('950 × 790')).toBe(true);
    expect(html).not.toContain('Размер бейджей');
  });

  it('shrinks and expands one seamless Kiku nameplate surface, not only its text', () => {
    for (const width of [60, 180]) {
      const html = renderToStaticMarkup(
        <ChatOverlay
          config={{ ...kikuConfig(), kikuNameplateWidth: width } as ReturnType<typeof kikuConfig>}
          isPreview
          externalMessages={[{ ...message, message: 'Hi' }]}
        />,
      );

      expect(html).toContain(`--kiku-nameplate-width:${width}px`);
      expect(html).toContain(`data-kiku-nameplate-width="${width}"`);
      expect(html).toContain('data-kiku-nameplate-rendering="single-surface"');
      expect(html).toContain('class="kiku-nameplate-surface"');
      expect(html).toContain(`x="313" y="331" width="${width - 5}" height="32" rx="6"`);
      expect(html).not.toContain('kiku-nameplate-slice');
      expect(html).toContain(`width="${width}" height="34"`);
    }
  });

  it('moves only the Illustrator paw with the resized nameplate', () => {
    const html = renderToStaticMarkup(
      <ChatOverlay
        config={{ ...kikuConfig(), kikuNameplateWidth: 60 } as ReturnType<typeof kikuConfig>}
        isPreview
        externalMessages={[{ ...message, message: 'Hi' }]}
      />,
    );

    expect(html).toContain('data-kiku-nameplate-decoration-shift="-18"');
    expect(html).toMatch(/class="kiku-nameplate-paw"[^>]*x="337" y="329" width="48" height="47" viewBox="355 329 48 47"/u);
    expect(html).not.toContain('class="kiku-nameplate-glow"');
    expect(html).not.toContain('kiku-nameplate-vacated-area');
  });

  it('removes stray Illustrator contours without cutting a hole in the message bubble', () => {
    const html = renderToStaticMarkup(
      <ChatOverlay
        config={{ ...kikuConfig(), kikuNameplateWidth: 180 } as ReturnType<typeof kikuConfig>}
        isPreview
        externalMessages={[{ ...message, message: 'Hi' }]}
      />,
    );

    expect(html).toContain('data-kiku-nameplate-extra-outlines="removed"');
    expect(html).toContain('data-kiku-original-nameplate-artwork="hidden-in-source"');
    expect(html).not.toContain('data-kiku-nameplate-glow-mask');
    expect(html).not.toMatch(/<rect x="312" y="323"[^>]*fill="black"/u);
    const baseArtwork = readFileSync(new URL('../assets/kiku/kiku-message-base.svg', import.meta.url), 'utf8');
    expect(baseArtwork).toContain('matrix(1,0,0,-1,687.2046,417.83198)');
    for (const transform of [
      'matrix(1,0,0,-1,375.0084,358.8686)',
      'matrix(1,0,0,-1,375.0084,478.21418)',
      'matrix(1,0,0,-1,375.0084,608.7543)',
    ]) {
      expect(baseArtwork).toContain(`path[transform="${transform}"][stroke-width=".25"]`);
    }
  });

  it('renders the approved 18 px Kiku username size', () => {
    const config = resolveEffectiveOverlayConfig({
      ...kikuConfig(),
      kikuNameplateWidth: 180,
      usernameFontSize: 18,
    });
    const html = renderToStaticMarkup(
      <ChatOverlay
        config={config}
        isPreview
        externalMessages={[message]}
      />,
    );

    expect(html).toContain('--kiku-name-size:18px');
  });

  it('maps every Kiku animation and treats None as no animation', () => {
    const getAnimationName = (chatMessageModule as unknown as {
      getMessageAnimationName?: (animation: string, isOut: boolean) => string | null;
    }).getMessageAnimationName;

    expect(getAnimationName).toBeDefined();
    expect(getAnimationName!('none', false)).toBeNull();
    expect(getAnimationName!('none', true)).toBeNull();
    expect(getAnimationName!('fadeIn', false)).toBe('chatFadeIn');
    expect(getAnimationName!('slideLeft', false)).toBe('chatSlideLeft');
    expect(getAnimationName!('slideRight', false)).toBe('chatSlideRight');
    expect(getAnimationName!('slideUp', false)).toBe('chatSlideUp');
    expect(getAnimationName!('popIn', false)).toBe('chatPopIn');
    expect(getAnimationName!('bounceIn', false)).toBe('chatBounceIn');
    expect(getAnimationName!('fadeOut', true)).toBe('chatFadeOut');
    expect(getAnimationName!('slideOutLeft', true)).toBe('chatSlideOutLeft');
    expect(getAnimationName!('slideOutRight', true)).toBe('chatSlideOutRight');
    expect(getAnimationName!('shrinkOut', true)).toBe('chatShrinkOut');
  });

  it('builds SVG view fragments that rasterize only the visible Illustrator crop', () => {
    const buildSvgViewUrl = (kikuMessageModule as unknown as {
      buildKikuSvgViewUrl?: (url: string, crop: { x: number; y: number; width: number; height: number }) => string;
    }).buildKikuSvgViewUrl;

    expect(buildSvgViewUrl).toBeDefined();
    expect(buildSvgViewUrl!('card.svg', { x: 270, y: 323, width: 430, height: 110 }))
      .toBe('card.svg#svgView(viewBox(270,323,430,110))');
  });

  it('uses the selected speed, 1 ms reduced motion, and immediate removal for no exit animation', () => {
    const getDuration = (chatMessageModule as unknown as {
      getMessageAnimationDurationMs?: (animation: string, speed: number, reducedMotion: boolean) => number;
    }).getMessageAnimationDurationMs;

    expect(getDuration).toBeDefined();
    expect(getDuration!('fadeOut', 420, false)).toBe(420);
    expect(getDuration!('fadeOut', 420, true)).toBe(1);
    expect(getDuration!('none', 420, false)).toBe(0);
    expect(getDuration!('none', 420, true)).toBe(0);
  });

  it('can zoom the configurator preview without changing the OBS canvas dimensions', () => {
    const getPreviewDisplayDimensions = (configuratorModule as unknown as {
      getPreviewDisplayDimensions?: (
        width: number,
        height: number,
        fitScale: number,
        zoomPercent: number,
      ) => { width: number; height: number; scale: number };
    }).getPreviewDisplayDimensions;

    expect(getPreviewDisplayDimensions).toBeDefined();
    expect(getPreviewDisplayDimensions!(950, 790, 0.5, 150)).toEqual({
      width: 712.5,
      height: 592.5,
      scale: 0.75,
    });
  });

  it('keeps newly arriving Kiku messages visible in a bounded frame', () => {
    const shouldAutoScroll = (chatOverlayModule as unknown as {
      shouldAutoScrollChat?: (config: typeof DEFAULT_CONFIG) => boolean;
    }).shouldAutoScrollChat;

    expect(shouldAutoScroll).toBeDefined();
    expect(shouldAutoScroll!({ ...DEFAULT_CONFIG, theme: 'kiku', layoutTemplate: 'kikuChat', direction: 'top-to-bottom' })).toBe(true);
    expect(shouldAutoScroll!({ ...DEFAULT_CONFIG, direction: 'top-to-bottom' })).toBe(false);
    expect(shouldAutoScroll!({ ...DEFAULT_CONFIG, direction: 'bottom-to-top' })).toBe(true);
  });
});
