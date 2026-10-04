import { useState, useEffect, useRef, useCallback } from 'react';
import { ChatMessage, Badge, EmoteData, BOTS } from '../types/chat';
import { startSocketKeepAlive } from '../utils/resourceLifecycle';

const IRC_URL = 'wss://irc-ws.chat.twitch.tv:443';

// Parse IRC tags from Twitch message
function parseTags(tagString: string): Record<string, string> {
  const tags: Record<string, string> = {};
  if (!tagString) return tags;
  tagString.split(';').forEach(pair => {
    const [key, value] = pair.split('=');
    if (key) tags[key] = value ?? '';
  });
  return tags;
}

// Parse badges from tag value
function parseBadges(badgeTag: string): Badge[] {
  if (!badgeTag) return [];
  return badgeTag.split(',').map(b => {
    const [type, version] = b.split('/');
    return { type, version };
  });
}

// Parse emotes from tag value
function parseEmotes(emotesTag: string): EmoteData[] {
  if (!emotesTag) return [];
  return emotesTag.split('/').map(emoteData => {
    const [id, posStr] = emoteData.split(':');
    const positions = posStr.split(',').map(p => {
      const [start, end] = p.split('-').map(Number);
      return { start, end };
    });
    return { id, positions };
  });
}

// Parse a full IRC line
function parseIRCLine(line: string): {
  tags: Record<string, string>;
  prefix: string;
  command: string;
  params: string[];
} | null {
  let rest = line.trim();
  if (!rest) return null;

  let tags: Record<string, string> = {};
  let prefix = '';

  if (rest.startsWith('@')) {
    const spaceIdx = rest.indexOf(' ');
    if (spaceIdx < 0) return null;
    tags = parseTags(rest.slice(1, spaceIdx));
    rest = rest.slice(spaceIdx + 1).trimStart();
  }

  if (rest.startsWith(':')) {
    const spaceIdx = rest.indexOf(' ');
    if (spaceIdx < 0) return null;
    prefix = rest.slice(1, spaceIdx);
    rest = rest.slice(spaceIdx + 1).trimStart();
  }

  const params: string[] = [];
  let trailing = '';
  const trailingIdx = rest.indexOf(' :');
  if (trailingIdx >= 0) {
    trailing = rest.slice(trailingIdx + 2);
    rest = rest.slice(0, trailingIdx);
  }

  const parts = rest.split(' ').filter(Boolean);
  const command = parts[0] ?? '';
  params.push(...parts.slice(1));
  if (trailingIdx >= 0) params.push(trailing);

  return { tags, prefix, command, params };
}

// Generate a unique ID
let msgIdCounter = 0;
function genId() {
  return `msg_${Date.now()}_${msgIdCounter++}`;
}

// Default Twitch colors for users without custom color
const DEFAULT_COLORS = [
  '#FF0000', '#0000FF', '#008000', '#B22222', '#FF7F50',
  '#9ACD32', '#FF4500', '#2E8B57', '#DAA520', '#D2691E',
  '#5F9EA0', '#1E90FF', '#FF69B4', '#8A2BE2', '#00FF7F',
];

function getDefaultColor(username: string): string {
  let hash = 0;
  for (let i = 0; i < username.length; i++) {
    hash = username.charCodeAt(i) + ((hash << 5) - hash);
  }
  return DEFAULT_COLORS[Math.abs(hash) % DEFAULT_COLORS.length];
}

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

interface UseTwitchChatOptions {
  channel: string;
  maxMessages?: number;
  hideBots?: boolean;
  hideCommands?: boolean;
  onMessage?: (msg: ChatMessage) => void;
}

export function useTwitchChat({
  channel,
  maxMessages = 50,
  hideBots = false,
  hideCommands = false,
  onMessage,
}: UseTwitchChatOptions) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [status, setStatus] = useState<ConnectionStatus>('disconnected');
  const wsRef = useRef<WebSocket | null>(null);
  const channelRef = useRef(channel);
  const keepAliveStopRef = useRef<(() => void) | null>(null);

  channelRef.current = channel;

  const closeCurrentConnection = useCallback(() => {
    const socket = wsRef.current;
    wsRef.current = null;
    keepAliveStopRef.current?.();
    keepAliveStopRef.current = null;
    socket?.close();
  }, []);

  const connect = useCallback(() => {
    if (!channelRef.current) return;
    closeCurrentConnection();
    setStatus('connecting');
    setMessages([]);

    const ws = new WebSocket(IRC_URL);
    wsRef.current = ws;
    const stopKeepAlive = startSocketKeepAlive(ws);
    keepAliveStopRef.current = stopKeepAlive;

    ws.onopen = () => {
      if (wsRef.current !== ws) return;
      // Anonymous connection (read-only) — no OAuth needed
      ws.send('CAP REQ :twitch.tv/tags twitch.tv/commands');
      ws.send('PASS SCHMOOPIIE');
      ws.send(`NICK justinfan${Math.floor(Math.random() * 80000 + 1000)}`);
      ws.send(`JOIN #${channelRef.current.toLowerCase()}`);
    };

    ws.onmessage = (event) => {
      if (wsRef.current !== ws) return;
      const lines = (event.data as string).split('\r\n').filter(Boolean);
      lines.forEach(line => {
        const parsed = parseIRCLine(line);
        if (!parsed) return;

        const { tags, command, params } = parsed;

        if (command === 'PING') {
          ws.send(`PONG :${params[0] ?? 'tmi.twitch.tv'}`);
          return;
        }

        if (command === '001' || command === 'JOIN') {
          setStatus('connected');
          return;
        }

        if (command === 'PRIVMSG') {
          const messageText = params[params.length - 1] ?? '';

          // Filter bots
          const username = tags['display-name']?.toLowerCase() || tags['login'] || 'anonymous';
          if (hideBots && BOTS.includes(username.toLowerCase())) return;

          // Filter commands
          if (hideCommands && messageText.startsWith('!')) return;

          const isAction = messageText.startsWith('\u0001ACTION') && messageText.endsWith('\u0001');
          const cleanMessage = isAction
            ? messageText.slice(8, -1)
            : messageText;

          const color = tags['color'] || getDefaultColor(username);
          const badges = parseBadges(tags['badges'] ?? '');
          const emotes = parseEmotes(tags['emotes'] ?? '');

          const badgeTypes = badges.map(b => b.type);

          const msg: ChatMessage = {
            id: tags['id'] ?? genId(),
            username,
            displayName: tags['display-name'] || username,
            color,
            message: cleanMessage,
            badges,
            emotes,
            timestamp: Date.now(),
            isSubscriber: badgeTypes.includes('subscriber') || tags['subscriber'] === '1',
            isMod: badgeTypes.includes('moderator') || tags['mod'] === '1',
            isVip: badgeTypes.includes('vip'),
            isBroadcaster: badgeTypes.includes('broadcaster'),
            isAction,
          };

          setMessages(prev => {
            const updated = [...prev, msg];
            return updated.slice(-maxMessages);
          });

          onMessage?.(msg);
        }

        if (command === 'CLEARCHAT') {
          const targetUser = params[params.length - 1];
          if (targetUser) {
            // Remove messages from banned/timed out user
            setMessages(prev => prev.filter(m => m.username.toLowerCase() !== targetUser.toLowerCase()));
          } else {
            // Clear all chat
            setMessages([]);
          }
        }

        if (command === 'CLEARMSG') {
          const msgId = tags['target-msg-id'];
          if (msgId) {
            setMessages(prev => prev.filter(m => m.id !== msgId));
          }
        }
      });
    };

    ws.onerror = () => {
      if (wsRef.current !== ws) return;
      setStatus('error');
    };

    ws.onclose = () => {
      stopKeepAlive();
      if (wsRef.current !== ws) return;
      wsRef.current = null;
      if (keepAliveStopRef.current === stopKeepAlive) keepAliveStopRef.current = null;
      setStatus(prev => prev !== 'error' ? 'disconnected' : prev);
    };
  }, [closeCurrentConnection, hideBots, hideCommands, maxMessages, onMessage]);

  const disconnect = useCallback(() => {
    closeCurrentConnection();
    setStatus('disconnected');
    setMessages([]);
  }, [closeCurrentConnection]);

  useEffect(() => {
    if (channel) {
      connect();
    } else {
      disconnect();
    }
    return closeCurrentConnection;
  }, [channel, closeCurrentConnection, connect, disconnect]);

  return { messages, status, connect, disconnect, setMessages };
}
