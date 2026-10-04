import { BOTS, type ChatMessage } from '../types/chat';
import { parseIRCLine, toChatMessage } from './twitchIrc';

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error';
export type TwitchSocket = Pick<WebSocket, 'readyState' | 'send' | 'close' | 'onopen' | 'onmessage' | 'onerror' | 'onclose'>;
export interface TwitchChatOptions {
  channel: string;
  maxMessages?: number;
  hideBots?: boolean;
  hideCommands?: boolean;
  onMessage?: (message: ChatMessage) => void;
}
export interface TwitchChatSnapshot { messages: ChatMessage[]; status: ConnectionStatus }
interface ClientDependencies {
  createSocket: (url: string) => TwitchSocket;
  now: () => number;
  random: () => number;
}

const IRC_URL = 'wss://irc-ws.chat.twitch.tv:443';
const MAX_SEEN_IDS = 2000;

function normalizeChannel(value: string): string | null {
  const channel = value.trim().replace(/^#/u, '').toLowerCase();
  return channel === '' || /^[a-z0-9_]{1,25}$/u.test(channel) ? channel : null;
}

function messageLimit(value: number | undefined): number {
  return value !== undefined && Number.isFinite(value) ? Math.max(1, Math.min(200, Math.floor(value))) : 50;
}

/** Owns one anonymous, read-only Twitch IRC session, including retry and cleanup. */
export function createTwitchChatClient(
  initialOptions: TwitchChatOptions,
  onChange: (snapshot: TwitchChatSnapshot) => void,
  dependencies: Partial<ClientDependencies> = {},
) {
  const deps = { createSocket: (url: string): TwitchSocket => new WebSocket(url), now: Date.now, random: Math.random, ...dependencies };
  let options = initialOptions;
  let channel = normalizeChannel(options.channel);
  let socket: TwitchSocket | null = null;
  let snapshot: TwitchChatSnapshot = { messages: [], status: 'disconnected' };
  let wanted = false;
  let disposed = false;
  let retryAttempt = 0;
  let counter = 0;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let joinTimer: ReturnType<typeof setTimeout> | null = null;
  let pongTimer: ReturnType<typeof setTimeout> | null = null;
  let pingTimer: ReturnType<typeof setInterval> | null = null;
  const seenIds = new Set<string>();

  const publish = (patch: Partial<TwitchChatSnapshot>) => {
    snapshot = { ...snapshot, ...patch };
    if (!disposed) onChange(snapshot);
  };
  const remember = (id: string) => {
    seenIds.add(id);
    if (seenIds.size > MAX_SEEN_IDS) seenIds.delete(seenIds.values().next().value!);
  };
  const clearSocketTimers = () => {
    if (joinTimer !== null) clearTimeout(joinTimer);
    if (pongTimer !== null) clearTimeout(pongTimer);
    if (pingTimer !== null) clearInterval(pingTimer);
    joinTimer = pongTimer = null;
    pingTimer = null;
  };
  const closeSocket = () => {
    clearSocketTimers();
    const old = socket;
    socket = null;
    if (old) {
      old.onopen = old.onmessage = old.onerror = old.onclose = null;
      old.close();
    }
  };
  const clearRetry = () => {
    if (retryTimer !== null) clearTimeout(retryTimer);
    retryTimer = null;
  };
  const failPermanently = () => {
    wanted = false;
    clearRetry();
    closeSocket();
    publish({ status: 'error' });
  };
  const retry = (status: ConnectionStatus = 'disconnected') => {
    closeSocket();
    if (!wanted || disposed || !channel || retryTimer !== null) return;
    publish({ status });
    const delay = Math.min(30000, 1000 * 2 ** Math.min(retryAttempt++, 5));
    retryTimer = setTimeout(() => {
      retryTimer = null;
      if (wanted && !disposed) openSocket();
    }, delay);
  };
  const send = (ws: TwitchSocket, value: string): boolean => {
    if (socket !== ws || ws.readyState !== 1) return false;
    try { ws.send(value); return true; }
    catch { retry('error'); return false; }
  };

  function openSocket() {
    if (!wanted || disposed || !channel) return;
    publish({ status: 'connecting' });
    let ws: TwitchSocket;
    try { ws = deps.createSocket(IRC_URL); }
    catch { retry('error'); return; }
    socket = ws;
    const joinedChannel = channel;
    const nick = `justinfan${Math.floor(deps.random() * 80000 + 1000)}`;
    let joined = false;
    const markJoined = () => {
      if (joined || socket !== ws) return;
      joined = true;
      retryAttempt = 0;
      if (joinTimer !== null) clearTimeout(joinTimer);
      joinTimer = null;
      publish({ status: 'connected' });
      pingTimer = setInterval(() => {
        if (!send(ws, 'PING :tmi.twitch.tv')) return;
        pongTimer = setTimeout(() => { if (socket === ws) retry('error'); }, 15000);
      }, 4 * 60 * 1000);
    };
    joinTimer = setTimeout(() => {
      if (socket !== ws) return;
      // Silence is also possible during a transient outage. Only an explicit
      // fatal NOTICE proves that retrying this channel cannot help.
      retry('error');
    }, 15000);

    ws.onopen = () => {
      if (socket !== ws) return;
      for (const command of ['CAP REQ :twitch.tv/tags twitch.tv/commands', 'PASS SCHMOOPIIE', `NICK ${nick}`, `JOIN #${joinedChannel}`]) {
        if (!send(ws, command)) break;
      }
    };
    ws.onmessage = event => {
      if (socket !== ws || typeof event.data !== 'string') return;
      for (const line of event.data.split('\r\n')) {
        if (socket !== ws) break;
        const parsed = parseIRCLine(line);
        if (!parsed) continue;
        const { command, tags, params, prefix } = parsed;
        if (command === 'PING') { send(ws, `PONG :${params[0] || 'tmi.twitch.tv'}`); continue; }
        if (command === 'PONG') {
          if (pongTimer !== null) clearTimeout(pongTimer);
          pongTimer = null;
          continue;
        }
        if (command === 'RECONNECT') { retry(); break; }
        if (command === 'NOTICE') {
          const fatalNotice = ['msg_channel_suspended', 'tos_ban'].includes(tags['msg-id']);
          const authFailed = params[0] === '*' && /authentication failed|improperly formatted auth|invalid nick/iu.test(params[1] || '');
          if ((fatalNotice && params[0]?.toLowerCase() === `#${joinedChannel}`) || authFailed) failPermanently();
          continue;
        }
        const room = params.find(param => param.startsWith('#'))?.toLowerCase();
        if (room !== `#${joinedChannel}`) continue;
        if (command === 'ROOMSTATE' || command === '366' || (command === 'JOIN' && prefix.split('!')[0].toLowerCase() === nick)) {
          markJoined();
          continue;
        }
        if (command === 'CLEARCHAT') {
          const target = params[1];
          publish({ messages: target ? snapshot.messages.filter(message => message.username !== target.toLowerCase()) : [] });
          continue;
        }
        if (command === 'CLEARMSG') {
          const id = tags['target-msg-id'];
          if (id) { remember(id); publish({ messages: snapshot.messages.filter(message => message.id !== id) }); }
          continue;
        }
        const message = toChatMessage(parsed, deps.now(), `msg_${deps.now()}_${counter++}`);
        if (!message) continue;
        markJoined();
        if (seenIds.has(message.id)) continue;
        remember(message.id);
        if (options.hideBots && BOTS.includes(message.username)) continue;
        if (options.hideCommands && message.message.startsWith('!')) continue;
        publish({ messages: [...snapshot.messages, message].slice(-messageLimit(options.maxMessages)) });
        options.onMessage?.(message);
      }
    };
    ws.onerror = () => { if (socket === ws) retry('error'); };
    ws.onclose = () => { if (socket === ws) retry(); };
  }

  const connect = () => {
    if (disposed) return;
    clearRetry();
    closeSocket();
    retryAttempt = 0;
    seenIds.clear();
    wanted = Boolean(channel);
    publish({ messages: [], status: channel === null ? 'error' : channel ? 'connecting' : 'disconnected' });
    if (wanted) openSocket();
  };
  const disconnect = () => {
    wanted = false;
    clearRetry();
    closeSocket();
    seenIds.clear();
    publish({ status: 'disconnected', messages: [] });
  };
  return {
    connect, disconnect,
    dispose() { disposed = true; disconnect(); },
    updateOptions(next: TwitchChatOptions) {
      const nextChannel = normalizeChannel(next.channel);
      const channelChanged = nextChannel !== channel;
      options = next;
      channel = nextChannel;
      if (disposed) return;
      if (channelChanged) connect();
      else if (snapshot.messages.length > messageLimit(next.maxMessages)) publish({ messages: snapshot.messages.slice(-messageLimit(next.maxMessages)) });
    },
    getSnapshot: () => snapshot,
    setMessages(next: ChatMessage[] | ((messages: ChatMessage[]) => ChatMessage[])) {
      if (!disposed) publish({ messages: (typeof next === 'function' ? next(snapshot.messages) : next).slice(-messageLimit(options.maxMessages)) });
    },
  };
}
