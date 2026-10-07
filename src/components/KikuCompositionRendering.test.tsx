import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, type ChatMessage } from '../types/chat';
import { KikuMessage } from './KikuMessage';
import { KikuFrame } from './KikuFrame';
import { KikuStage } from './KikuStage';
import type { ReactNode } from 'react';

const markup = (node: ReactNode) => renderToStaticMarkup(node).replace(/(?:href|src)="data:[^"]*"/gu, 'href="[bundled artwork]"');

const message: ChatMessage = { id: 'composition', username: 'viewer', displayName: 'Viewer', color: '#ffffff', message: 'Hi', badges: [], emotes: [], timestamp: 1, isSubscriber: false, isMod: false, isVip: false, isBroadcaster: false, isAction: false };

describe('Kiku composition rendering', () => {
  it('places bubbles against the selected horizontal anchor instead of always centering them', () => {
    for (const [anchor, alignment] of [['top-left', 'flex-start'], ['bottom-right', 'flex-end']] as const) {
      const html = markup(<KikuFrame config={{ ...DEFAULT_CONFIG, kikuSceneMode: 'bubbles', chatAnchor: anchor }}>chat</KikuFrame>);
      expect(html).toContain(`justify-content:${alignment}`);
      expect(html).not.toContain('justify-content:center');
    }
  });
  it('moves room and bubbles chat in their own source canvas coordinate systems', () => {
    const room = markup(<KikuStage config={{ ...DEFAULT_CONFIG, theme: 'kiku', kikuSceneMode: 'room', kikuChatOffsetX: 192, kikuChatOffsetY: 108 }}>chat</KikuStage>);
    expect(room).toContain('left:24.0625%');
    expect(Number(room.match(/top:([\d.]+)%/u)?.[1])).toBeCloseTo(39.9074, 6);
    const bubbles = markup(<KikuFrame config={{ ...DEFAULT_CONFIG, kikuSceneMode: 'bubbles', kikuChatOffsetX: 50, kikuChatOffsetY: 79 }}>chat</KikuFrame>);
    expect(bubbles).toContain('transform:translate(10%, 10%)');
    expect(bubbles).not.toContain('kiku-overlay-vector');
  });
  it('moves the nameplate surface and text together, with independent body, marker, and paw offsets', () => {
    const config = { ...DEFAULT_CONFIG, kikuNameplateOffsetX: 20, kikuNameplateOffsetY: 10, kikuBodyOffsetX: -8, kikuBodyOffsetY: 12, kikuRoleMarkerOffsetX: 5, kikuPawOffsetX: 7 };
    const html = markup(<KikuMessage message={message} config={config}>Hi</KikuMessage>);
    expect(html).toMatch(/class="kiku-nameplate-artwork"[^>]*transform="translate\(20 10\)"/u);
    expect(html).toContain('<foreignObject x="332" y="339"');
    expect(html).toContain('<foreignObject x="302" y="382"');
    expect(html).toMatch(/class="kiku-role-marker"[^>]*x="275"/u);
    expect(html).toMatch(/class="kiku-nameplate-paw"[^>]*x="362" y="329"/u);
  });

  it('moves and resets the nameplate without translating the independently positioned paw', () => {
    for (const nameplateOffset of [0, 20, -20]) {
      const config = { ...DEFAULT_CONFIG, kikuNameplateOffsetX: nameplateOffset, kikuNameplateOffsetY: nameplateOffset, kikuPawOffsetX: 7, kikuPawOffsetY: 3 };
      const html = markup(<KikuMessage message={message} config={config}>Hi</KikuMessage>);
      expect(html).toMatch(/class="kiku-nameplate-paw"[^>]*x="362" y="332"/u);
    }
  });

  it('renders named composition handles only in the editing preview', () => {
    const config = { ...DEFAULT_CONFIG, theme: 'kiku' as const };
    const editor = { enabled: true, selectedTarget: 'body' as const, onSelectTarget: () => {} };
    const html = markup(<KikuMessage message={message} config={config} kikuEditor={editor} onUpdateConfig={() => {}}>Hi</KikuMessage>);
    expect(html).toContain('data-kiku-edit-target="body"');
    expect(html).toContain('aria-label="Плашка сообщения"');
    expect(html).toContain('aria-pressed="true"');
    expect(markup(<KikuMessage message={message} config={config}>Hi</KikuMessage>)).not.toContain('data-kiku-edit-target');
  });

  it('applies foreground opacity without a CSS override and translates frame separately from chat', () => {
    const html = markup(<KikuFrame config={{ ...DEFAULT_CONFIG, kikuFrameOpacity: 37, kikuFrameOffsetX: 30, kikuChatOffsetY: -20 }}>chat</KikuFrame>);
    expect(html).toContain('data-kiku-composition="frame" transform="translate(30 0)"');
    expect(html).toContain('opacity:0.37');
    expect(html).toContain('<foreignObject x="270" y="303"');
  });

  it('renders supported text effects, emote-only scaling and motion-safe shimmer', () => {
    const config = { ...DEFAULT_CONFIG, textGlowIntensity: 0, messageTextOpacity: 45, messageTextStrokeWidth: 1, textAlign: 'right' as const, nicknameGradient: true, enableShimmer: true, kikuDecorationOpacity: 50, emoteSize: 24, emoteOnlyScale: 2 };
    const html = markup(<KikuMessage message={message} config={config} isEmoteOnly>Hi</KikuMessage>);
    expect(html).toContain('text-shadow:none');
    expect(html).toContain('opacity:0.45');
    expect(html).toContain('-webkit-text-stroke:1px');
    expect(html).toContain('text-align:right');
    expect(html).toContain('--kiku-emote-size:42px');
    expect(html).toContain('data-kiku-lines="2"');
    expect(html).toContain('data-kiku-shimmer');
    expect(html).toMatch(/class="kiku-nameplate-paw"[^>]*style="opacity:0.5"/u);
    const reduced = markup(<KikuMessage message={message} config={{ ...config, reducedMotion: true }}>Hi</KikuMessage>);
    expect(reduced).not.toContain('data-kiku-shimmer');
  });
});
