import type { Badge, ChatMessage, EmoteData } from '../types/chat';

export interface IRCMessage { tags: Record<string, string>; prefix: string; command: string; params: string[] }

const tagEscapes: Record<string, string> = { ':': ';', s: ' ', '\\': '\\', r: '\r', n: '\n' };
const noticeEvents: Record<string, ChatMessage['systemEvent']> = {
  sub: 'sub', resub: 'resub', subgift: 'giftsub', submysterygift: 'massgift', raid: 'raid',
};

export function parseIRCLine(line: string): IRCMessage | null {
  let rest = line.replace(/[\r\n]+$/u, '').trimStart();
  if (!rest) return null;
  const tags: Record<string, string> = {};
  let prefix = '';
  if (rest.startsWith('@')) {
    const space = rest.indexOf(' ');
    if (space < 0) return null;
    for (const pair of rest.slice(1, space).split(';')) {
      const separator = pair.indexOf('=');
      const key = separator < 0 ? pair : pair.slice(0, separator);
      const value = separator < 0 ? '' : pair.slice(separator + 1);
      if (key) tags[key] = !value.includes('\\') ? value : value.replace(/\\([\s\S])|\\$/gu, (_match, escaped: string | undefined) => {
        return escaped === undefined ? '' : tagEscapes[escaped] ?? escaped;
      });
    }
    rest = rest.slice(space + 1).trimStart();
  }
  if (rest.startsWith(':')) {
    const space = rest.indexOf(' ');
    if (space < 0) return null;
    prefix = rest.slice(1, space);
    rest = rest.slice(space + 1).trimStart();
  }
  const trailingIndex = rest.indexOf(' :');
  const trailing = trailingIndex >= 0 ? rest.slice(trailingIndex + 2) : null;
  if (trailingIndex >= 0) rest = rest.slice(0, trailingIndex);
  const [command = '', ...params] = rest.split(' ').filter(Boolean);
  if (trailing !== null) params.push(trailing);
  return { tags, prefix, command, params };
}

export function parseEmotes(value: string, length: number): EmoteData[] {
  if (!value) return [];
  return value.split('/').flatMap(entry => {
    const [id, ranges] = entry.split(':');
    if (!id || !/^[\w-]+$/u.test(id) || !ranges) return [];
    const positions = ranges.split(',').flatMap(range => {
      if (!/^\d+-\d+$/u.test(range)) return [];
      const [start, end] = range.split('-').map(Number);
      return start <= end && end < length ? [{ start, end }] : [];
    });
    return positions.length ? [{ id, positions }] : [];
  });
}

/** Only a positive, integer, decimal UNIX millisecond tag can order server events. */
export function readServerTime(value: string | undefined): number | undefined {
  if (!value || !/^\d+$/u.test(value)) return undefined;
  const n = Number(value);
  return n > 0 && n <= 8_640_000_000_000_000 ? n : undefined;
}

export function toChatMessage(parsed: IRCMessage, now: number, fallbackId: string): ChatMessage | null {
  if (parsed.command !== 'PRIVMSG' && parsed.command !== 'USERNOTICE') return null;
  const { tags, params, prefix, command } = parsed;
  if (command === 'PRIVMSG' && params.length < 2) return null;
  const systemEvent = command === 'USERNOTICE' && Object.prototype.hasOwnProperty.call(noticeEvents, tags['msg-id'])
    ? noticeEvents[tags['msg-id']] : undefined;
  if (command === 'USERNOTICE' && !systemEvent) return null;
  const raw = params[1] ?? tags['system-msg'] ?? '';
  const isAction = raw.startsWith('\u0001ACTION ') && raw.endsWith('\u0001');
  const message = isAction ? raw.slice(8, -1) : raw;
  const username = (command === 'PRIVMSG' ? prefix.split('!')[0] : tags.login)?.toLowerCase() || 'anonymous';
  const badges: Badge[] = (tags.badges || '').split(',').filter(Boolean).map(value => {
    const [type, version = '1'] = value.split('/');
    return { type, version };
  });
  const serverTime = readServerTime(tags['tmi-sent-ts']);
  const bits = positiveNumber(tags.bits);
  const plan = tags['msg-param-sub-plan'];
  const emotes = tags.emotes ? parseEmotes(tags.emotes, [...message].length) : [];
  return { id: tags.id || fallbackId, username, displayName: tags['display-name'] || username,
    color: tags.color || defaultColor(username), message, badges, emotes,
    timestamp: serverTime ?? now, serverTimed: serverTime === undefined ? undefined : true,
    userId: tags['user-id'] || undefined,
    isSubscriber: badges.some(b => b.type === 'subscriber') || tags.subscriber === '1',
    isMod: badges.some(b => b.type === 'moderator') || tags.mod === '1', isVip: badges.some(b => b.type === 'vip'),
    isBroadcaster: badges.some(b => b.type === 'broadcaster'), isAction,
    ...(bits ? { systemEvent: 'bits' as const, bitsAmount: bits } : {}),
    ...(systemEvent ? { systemEvent } : {}),
    ...(systemEvent === 'sub' || systemEvent === 'resub' || systemEvent === 'giftsub'
      ? { subTier: plan === '3000' ? 3 as const : plan === '2000' ? 2 as const : 1 as const,
        subMonths: positiveNumber(tags['msg-param-cumulative-months'] || tags['msg-param-months']) } : {}),
    ...(systemEvent === 'giftsub' ? { giftCount: 1 } : {}),
    ...(systemEvent === 'massgift' ? { giftCount: positiveNumber(tags['msg-param-mass-gift-count']) ?? 1 } : {}),
  };
}

function positiveNumber(value: string | undefined): number | undefined {
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 ? number : undefined;
}

const DEFAULT_COLORS = ['#FF0000', '#0000FF', '#008000', '#B22222', '#FF7F50', '#9ACD32', '#FF4500', '#2E8B57', '#DAA520', '#D2691E', '#5F9EA0', '#1E90FF', '#FF69B4', '#8A2BE2', '#00FF7F'];
function defaultColor(username: string): string {
  let hash = 0;
  for (const character of username) hash = character.charCodeAt(0) + ((hash << 5) - hash);
  return DEFAULT_COLORS[Math.abs(hash) % DEFAULT_COLORS.length];
}
