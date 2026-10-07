import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, type ChatMessage } from '../types/chat';
import { ChatMessageItem } from './ChatMessage';
import { ChatOverlay, collapseSameUserMessages, collapseSpamMessages } from './ChatOverlay';
import { parseDemoEmotes } from './DemoMessages';
import { getMessageDisplayFlags } from '../utils/overlayConfigTools';

const message: ChatMessage = {
  id: 'first', username: 'viewer', displayName: 'Viewer', color: '#ffffff',
  message: 'hello', badges: [], emotes: [], timestamp: 100,
  isSubscriber: false, isMod: false, isVip: false, isBroadcaster: false, isAction: false,
};

describe('preview message filtering', () => {
  it('applies the message limit immediately to a paused external preview', () => {
    const oldest = { ...message, id: 'oldest', message: 'OLDEST_PREVIEW_CONTENT' };
    const latest = { ...message, id: 'latest', message: 'LATEST_PREVIEW_CONTENT' };
    const html = renderToStaticMarkup(<ChatOverlay config={{ ...DEFAULT_CONFIG, maxMessages: 1 }} isPreview externalMessages={[oldest, latest]} />);
    expect(html.includes('OLDEST_PREVIEW_CONTENT')).toBe(false);
    expect(html.includes('LATEST_PREVIEW_CONTENT')).toBe(true);
  });
  it('applies bot and command filters to external preview messages', () => {
    const bot = { ...message, id: 'bot', username: 'nightbot', message: 'UNIQUE_BOT_CONTENT' };
    const command = { ...message, id: 'command', message: '!UNIQUE_COMMAND_CONTENT' };
    const viewer = { ...message, id: 'viewer', message: 'UNIQUE_VIEWER_CONTENT' };
    const config = { ...DEFAULT_CONFIG, hideAfter: 0 };
    const filtered = renderToStaticMarkup(<ChatOverlay config={config} isPreview externalMessages={[bot, command, viewer]} />);
    expect(filtered.includes('UNIQUE_BOT_CONTENT')).toBe(false);
    expect(filtered.includes('UNIQUE_COMMAND_CONTENT')).toBe(false);
    expect(filtered.includes('UNIQUE_VIEWER_CONTENT')).toBe(true);
    const unfiltered = renderToStaticMarkup(<ChatOverlay config={{ ...config, hideBots: false, hideCommands: false }} isPreview externalMessages={[bot, command, viewer]} />);
    expect(unfiltered.includes('UNIQUE_BOT_CONTENT')).toBe(true);
    expect(unfiltered.includes('UNIQUE_COMMAND_CONTENT')).toBe(true);
  });
});

describe('message aggregation identity and events', () => {
  it('uses the latest delivery identity so a repeated message can reappear after auto-hide', () => {
    const latest = { ...message, id: 'latest', timestamp: 200 };
    const [collapsed] = collapseSpamMessages([message, latest], true);
    expect(collapsed.id).toBe('latest');
    expect(collapsed.timestamp).toBe(200);
    expect(collapsed.spamCount).toBe(2);
  });

  it('uses the latest identity when a user adds text to an already displayed group', () => {
    const latest = { ...message, id: 'latest', message: 'again', timestamp: 200 };
    const [collapsed] = collapseSameUserMessages([message, latest], true);
    expect(collapsed.id).toBe('latest');
    expect(collapsed.message).toBe('hello / again');
  });

  it('keeps subscription and Bits events as separate cards even when the text repeats', () => {
    const sub = { ...message, systemEvent: 'sub' as const };
    const bits = { ...message, id: 'bits', systemEvent: 'bits' as const, bitsAmount: 100 };
    expect(collapseSpamMessages([sub, bits], true)).toHaveLength(2);
  });
});

describe('Unicode emote positions', () => {
  it('emphasizes mentions when that text accent is selected independently of highlighting', () => {
    const input = { ...message, message: '@alice Kappa' };
    expect(getMessageDisplayFlags(input, { ...DEFAULT_CONFIG, bodyEmphasis: 'mentions', highlightMentions: false, streamerName: 'alice' }).hasMention).toBe(true);
  });
  it('uses code points when demo text starts with an emoji', () => {
    expect(parseDemoEmotes('🙂 Kappa')).toEqual([{ id: '25', positions: [{ start: 2, end: 6 }] }]);
  });

  it('recognizes an emote-only message whose emote name uses an astral character', () => {
    const input = { ...message, message: '🙂', emotes: [{ id: '25', positions: [{ start: 0, end: 0 }] }] };
    expect(getMessageDisplayFlags(input, DEFAULT_CONFIG).isEmoteOnly).toBe(true);
  });

  it('keeps Twitch emotes aligned after a Kiku continuation containing emoji', () => {
    const text = `${'🙂'.repeat(100)} Kappa`;
    const input = { ...message, message: text, emotes: [{ id: '25', positions: [{ start: 101, end: 105 }] }] };
    const markup = renderToStaticMarkup(<ChatMessageItem message={input} config={{ ...DEFAULT_CONFIG, layoutTemplate: 'kikuChat' }} />);
    expect(markup.includes('alt="Kappa"')).toBe(true);
    expect(markup.includes('alt="" title=""')).toBe(false);
  });
});
