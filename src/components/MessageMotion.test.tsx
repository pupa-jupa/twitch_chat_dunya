import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, type ChatMessage, type OverlayConfig } from '../types/chat';
import { applyThemePreset, resolveEffectiveOverlayConfig } from '../utils/overlayConfigTools';
import { ChatMessageItem } from './ChatMessage';
import { ChatOverlay, collapseSameUserMessages, collapseSpamMessages } from './ChatOverlay';

const source = readFileSync(new URL('./ChatMessage.tsx', import.meta.url), 'utf8');
const overlaySource = readFileSync(new URL('./ChatOverlay.tsx', import.meta.url), 'utf8');
const flowHookSource = readFileSync(new URL('../hooks/useMessageFlowMotion.ts', import.meta.url), 'utf8');
const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');

const message: ChatMessage = {
  id: 'motion-message',
  username: 'motion_user',
  displayName: 'MotionUser',
  color: '#ffffff',
  message: 'Проверка плавного потока сообщений',
  badges: [],
  emotes: [],
  timestamp: 1_700_000_000_000,
  isSubscriber: false,
  isMod: false,
  isVip: false,
  isBroadcaster: false,
  isAction: false,
};

function renderMessage(config: OverlayConfig): string {
  return renderToStaticMarkup(<ChatMessageItem message={message} config={config} />);
}

describe('chat message motion architecture', () => {
  it('places the newest message at the edge selected by the flow direction', () => {
    const oldest = {
      ...message,
      id: 'oldest',
      username: 'oldest_user',
      displayName: 'OldestMessage',
      message: 'UNIQUE_OLDEST_CONTENT',
    };
    const newest = {
      ...message,
      id: 'newest',
      username: 'newest_user',
      displayName: 'NewestMessage',
      message: 'UNIQUE_NEWEST_CONTENT',
    };
    const base = resolveEffectiveOverlayConfig({
      ...applyThemePreset(DEFAULT_CONFIG, 'kiku'),
      kikuSceneMode: 'bubbles',
      animationIn: 'none',
      hideAfter: 0,
      collapseSameUser: false,
      enableSpamCollapse: false,
    } as OverlayConfig);

    for (const direction of ['top-to-bottom', 'bottom-to-top'] as const) {
      const html = renderToStaticMarkup(
        <ChatOverlay
          config={{ ...base, direction }}
          isPreview
          externalMessages={[oldest, newest]}
        />,
      );

      expect(html.indexOf('UNIQUE_NEWEST_CONTENT')).toBeLessThan(html.indexOf('UNIQUE_OLDEST_CONTENT'));
      expect(html).toContain(`flex-direction:${direction === 'bottom-to-top' ? 'column-reverse' : 'column'}`);
    }
  });

  it('keeps message shells at final geometry and moves the list through the compositor', () => {
    const classic = { ...DEFAULT_CONFIG, animationIn: 'slideUp', animationSpeed: 320 } as OverlayConfig;
    const kiku = resolveEffectiveOverlayConfig(applyThemePreset(DEFAULT_CONFIG, 'kiku'));

    for (const html of [renderMessage(classic), renderMessage(kiku)]) {
      expect(html).toContain('class="chat-message-flow');
      expect(html).toContain('data-message-flow-state="preparing"');
      expect(html).toContain('--chat-flow-duration:320ms');
      expect(html).not.toContain('grid-template-rows');
    }

    expect(css).not.toMatch(/\.chat-message-flow\s*\{[\s\S]*transition-property:\s*grid-template-rows/u);
    expect(overlaySource).toContain('useMessageFlowMotion');
    expect(overlaySource).toContain('flowLayoutRevision');
  });

  it('takes an exiting message out of layout while preserving its measured visual geometry', () => {
    expect(source).toContain('exitGeometry');
    expect(source).toContain('position: \'absolute\'');
    expect(source).toContain('onFlowLayoutChange');
  });

  it('falls back without Web Animations and clears active flow work when hidden', () => {
    expect(flowHookSource).toContain("typeof element.animate !== 'function'");
    expect(flowHookSource).toContain("document.addEventListener('visibilitychange'");
    expect(flowHookSource).toContain('activeAnimationsRef.current.clear()');
  });

  it('starts entry on the next animation frame without an arbitrary timer or competing opacity transition', () => {
    expect(source).toMatch(/requestAnimationFrame\(\(\)\s*=>\s*setEntered\(true\)\)/u);
    expect(source).not.toContain('setTimeout(() => setEntered(true), 20)');
    expect(source).not.toContain('transition: entered && !hiding && animIn');
  });

  it('lets the explicit Reduced motion setting control animations even when the OS preference is enabled', () => {
    expect(css).not.toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]{0,220}animation:\s*none\s*!important/u);
    expect(css).toContain('.message-reduced-motion');
  });

  it('preserves unchanged message references while collapsing only affected entries', () => {
    const another = { ...message, id: 'another', username: 'another', message: 'другой текст' };
    const repeated = { ...message, id: 'repeated', timestamp: message.timestamp + 1 };

    const untouchedSpam = collapseSpamMessages([message, another], true);
    expect(untouchedSpam[0]).toBe(message);
    expect(untouchedSpam[1]).toBe(another);

    const collapsedSpam = collapseSpamMessages([message, repeated, another], true);
    expect(collapsedSpam[0]).not.toBe(message);
    expect(collapsedSpam[1]).toBe(another);

    const sameUser = { ...message, id: 'same-user', message: 'продолжение' };
    const collapsedUser = collapseSameUserMessages([message, sameUser, another], true);
    expect(collapsedUser[0]).not.toBe(message);
    expect(collapsedUser[1]).toBe(another);
  });

  it('memoizes message cards and stabilizes the preview config callback', () => {
    expect(source).toContain('React.memo(ChatMessageItemComponent)');
    const configuratorSource = readFileSync(new URL('./ConfiguratorV2.tsx', import.meta.url), 'utf8');
    expect(configuratorSource).toContain('handlePreviewConfigUpdate');
    expect(configuratorSource).toContain('onUpdateConfig={handlePreviewConfigUpdate}');
  });
});
