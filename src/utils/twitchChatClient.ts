import { BOTS, MAX_MESSAGES, type ChatMessage } from '../types/chat';
import { createModerationHistory } from './twitchModeration';
import { parseIRCLine, readServerTime, toChatMessage } from './twitchIrc';

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error';
export type TwitchSocket = Pick<WebSocket, 'readyState' | 'send' | 'close' | 'onopen' | 'onmessage' | 'onerror' | 'onclose'>;
interface HistoryOptions {
  maxMessages?: number;
  hideBots?: boolean;
  hideCommands?: boolean;
}
export interface TwitchChatOptions extends HistoryOptions {
  channel: string;
  secondary?: HistoryOptions;
  onMessage?: (message: ChatMessage) => void;
}
export interface TwitchChatSnapshot { messages: ChatMessage[]; secondaryMessages?: ChatMessage[]; status: ConnectionStatus }
interface ClientDependencies {
  createSocket: (url: string) => TwitchSocket;
  now: () => number;
  random: () => number;
}

const IRC_URL = 'wss://irc-ws.chat.twitch.tv:443';
const MAX_SEEN_IDS = 2000;

export function normalizeChannel(value: string): string | null {
  const channel = value.trim().replace(/^#/u, '').toLowerCase();
  return channel === '' || /^[a-z0-9_]{1,25}$/u.test(channel) ? channel : null;
}

function messageLimit(value: number | undefined): number {
  return value !== undefined && Number.isFinite(value) ? Math.max(1, Math.min(MAX_MESSAGES, Math.floor(value))) : 50;
}

export function passesChatFilters(message: ChatMessage, { hideBots, hideCommands }: HistoryOptions) {
  return !(hideBots && BOTS.includes(message.username.toLowerCase())) && !(hideCommands && message.message.startsWith('!'));
}

function trimHistory(messages: ChatMessage[], rules: HistoryOptions) {
  const limit = messageLimit(rules.maxMessages);
  return messages.length > limit ? messages.slice(-limit) : messages;
}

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
  let lastPublished = snapshot;
  let wanted = false;
  let disposed = false;
  let retryAttempt = 0;
  let counter = 0;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let joinTimer: ReturnType<typeof setTimeout> | null = null;
  let pongTimer: ReturnType<typeof setTimeout> | null = null;
  let pingTimer: ReturnType<typeof setInterval> | null = null;
  const seenIds = new Set<string>();
  let oldest: SetIterator<string> | undefined;
  const resetSeen = () => { oldest = undefined; seenIds.clear(); };
  const clears = createModerationHistory(MAX_SEEN_IDS);
  const retainedIds = new Map<string, number>();

  const notify = () => {
    if (disposed || lastPublished === snapshot) return;
    lastPublished = snapshot;
    onChange(snapshot);
  };
  const replaceHistory = (messages: ChatMessage[], secondaryMessages: ChatMessage[] | undefined = options.secondary ? [] : undefined) => {
    retainedIds.clear();
    const all = secondaryMessages ? messages.concat(secondaryMessages) : messages;
    for (const { id } of all) retainedIds.set(id, (retainedIds.get(id) ?? 0) + 1);
    snapshot = { status: snapshot.status, messages, secondaryMessages };
  };
  const appendMessage = (previous: ChatMessage[], message: ChatMessage, rules: HistoryOptions) => {
    const firstKept = Math.max(0, previous.length + 1 - messageLimit(rules.maxMessages));
    for (let index = 0; index < firstKept; index++) {
      const { id } = previous[index];
      const count = retainedIds.get(id) ?? 0;
      if (count <= 1) retainedIds.delete(id);
      else retainedIds.set(id, count - 1);
    }
    const messages = previous.slice(firstKept);
    messages.push(message);
    retainedIds.set(message.id, (retainedIds.get(message.id) ?? 0) + 1);
    return messages;
  };
  const remember = (id: string) => {
    seenIds.add(id);
    // Only advance on overflow: every yielded ID is deleted before the next call.
    if (seenIds.size > MAX_SEEN_IDS) seenIds.delete((oldest ??= seenIds.values()).next().value!);
  };
  const rememberRemoved = (id: string) => {
    // A deletion may refresh the same ID many times without any overflow.
    oldest = undefined;
    seenIds.delete(id);
    remember(id);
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
    snapshot = { ...snapshot, status: 'error' };
    notify();
  };
  const retry = (status: ConnectionStatus = 'disconnected') => {
    closeSocket();
    if (!wanted || disposed || !channel || retryTimer !== null) return;
    const delay = Math.min(30000, 1000 * 2 ** Math.min(retryAttempt++, 5));
    retryTimer = setTimeout(() => {
      retryTimer = null;
      if (wanted && !disposed) openSocket();
    }, delay);
    snapshot = { ...snapshot, status };
    notify();
  };
  const send = (ws: TwitchSocket, value: string): boolean => {
    if (socket !== ws || ws.readyState !== 1) return false;
    try { ws.send(value); return true; }
    catch { retry('error'); return false; }
  };

  function openSocket() {
    if (!wanted || disposed || !channel) return;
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
      snapshot = { ...snapshot, status: 'connected' };
      pingTimer = setInterval(() => {
        if (!send(ws, 'PING :tmi.twitch.tv')) return;
        pongTimer = setTimeout(() => { if (socket === ws) retry('error'); }, 15000);
      }, 4 * 60 * 1000);
    };
    joinTimer = setTimeout(() => {
      if (socket !== ws) return;
      retry('error');
    }, 15000);

    ws.onopen = () => {
      if (socket !== ws) return;
      for (const command of ['CAP REQ :twitch.tv/tags twitch.tv/commands', 'PASS SCHMOOPIIE', `NICK ${nick}`, `JOIN #${joinedChannel}`]) {
        if (!send(ws, command)) break;
      }
    };
    const receiveFrame = (data: string) => {
      let observerFailure: { error: unknown } | undefined;
      for (const line of data.split('\r\n')) {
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
        const room = params[command === '366' ? 1 : 0]?.toLowerCase();
        if (room !== `#${joinedChannel}`) continue;
        if (command === 'ROOMSTATE' || command === '366' || (command === 'JOIN' && prefix.split('!')[0].toLowerCase() === nick)) {
          markJoined();
          continue;
        }
        if (command === 'CLEARCHAT') {
          const { messages, secondaryMessages } = snapshot;
          const all = secondaryMessages ? [...new Set(messages.concat(secondaryMessages))] : messages;
          const remaining = clears.onClear(all, params[1]?.toLowerCase(),
            tags['target-user-id'], readServerTime(tags['tmi-sent-ts']), rememberRemoved);
          if (remaining.length === all.length) continue;
          if (secondaryMessages) {
            const kept = new Set(remaining);
            replaceHistory(messages.filter(m => kept.has(m)), secondaryMessages.filter(m => kept.has(m)));
          } else replaceHistory(remaining);
          continue;
        }
        if (command === 'CLEARMSG') {
          const id = tags['target-msg-id'];
          if (id) {
            rememberRemoved(id);
            if (retainedIds.has(id)) replaceHistory(
              snapshot.messages.filter(message => message.id !== id),
              snapshot.secondaryMessages?.filter(message => message.id !== id),
            );
          }
          continue;
        }
        if (command !== 'PRIVMSG' && command !== 'USERNOTICE') continue;
        if (joined && tags.id && (seenIds.has(tags.id) || retainedIds.has(tags.id))) continue;
        const now = deps.now();
        const message = toChatMessage(parsed, now, tags.id || `msg_${now}_${counter++}`);
        if (!message) continue;
        markJoined();
        if (seenIds.has(message.id) || retainedIds.has(message.id)) continue;
        remember(message.id);
        const primary = passesChatFilters(message, options);
        const secondary = options.secondary && passesChatFilters(message, options.secondary) ? options.secondary : undefined;
        if ((!primary && !secondary) || clears.rejects(message)) continue;
        snapshot = {
          status: snapshot.status,
          messages: primary ? appendMessage(snapshot.messages, message, options) : snapshot.messages,
          secondaryMessages: secondary ? appendMessage(snapshot.secondaryMessages ?? [], message, secondary) : snapshot.secondaryMessages,
        };
        try { options.onMessage?.(message); }
        catch (error) { observerFailure ??= { error }; }
      }
      if (observerFailure) throw observerFailure.error;
    };
    ws.onmessage = event => {
      if (socket !== ws || typeof event.data !== 'string') return;
      try {
        receiveFrame(event.data);
      } finally {
        if (socket === ws) notify();
      }
    };
    ws.onerror = () => { if (socket === ws) retry('error'); };
    ws.onclose = () => { if (socket === ws) retry(); };
    snapshot = { ...snapshot, status: 'connecting' };
    notify();
  }

  const connect = () => {
    if (disposed) return;
    clearRetry();
    closeSocket();
    retryAttempt = 0;
    resetSeen();
    clears.reset();
    wanted = Boolean(channel);
    replaceHistory([]);
    snapshot = { ...snapshot, status: channel === null ? 'error' : channel ? 'connecting' : 'disconnected' };
    if (wanted) openSocket();
    else notify();
  };
  const disconnect = () => {
    wanted = false;
    clearRetry();
    closeSocket();
    resetSeen();
    clears.reset();
    replaceHistory([]);
    snapshot = { ...snapshot, status: 'disconnected' };
    notify();
  };
  return {
    connect, disconnect,
    dispose() {
      disposed = true;
      disconnect();
      lastPublished = snapshot;
    },
    updateOptions(next: TwitchChatOptions) {
      const nextChannel = normalizeChannel(next.channel);
      const channelChanged = nextChannel !== channel;
      options = next;
      channel = nextChannel;
      if (disposed) return;
      if (channelChanged) return connect();
      const messages = trimHistory(snapshot.messages, next);
      const other = next.secondary ? trimHistory(snapshot.secondaryMessages ?? [], next.secondary) : undefined;
      if (messages !== snapshot.messages || other !== snapshot.secondaryMessages) {
        replaceHistory(messages, other);
        notify();
      }
    },
    getSnapshot: () => snapshot,
    setMessages(next: ChatMessage[] | ((messages: ChatMessage[]) => ChatMessage[])) {
      if (disposed) return;
      const base = snapshot;
      const messages = typeof next === 'function' ? next(base.messages) : next;
      if (base !== snapshot) return;
      replaceHistory(messages.slice(-messageLimit(options.maxMessages)), snapshot.secondaryMessages);
      notify();
    },
  };
}
