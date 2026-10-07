import { ChatMessage, SystemEventType } from '../types/chat';

// Real Twitch emote IDs for popular global emotes
const TWITCH_EMOTE_MAP: Record<string, string> = {
  'PogChamp':    '305954156',
  'LUL':         '425618',
  'Kappa':       '25',
  'Kreygasm':    '41',
  'BibleThump':  '86',
  'CoolCat':     '58765',
  'TriHard':     '120232',
  'WutFace':     '28087',
  'ResidentSleeper': '245',
  'Pog':         '305954156',
  'EZ':          '793765',
  'KEKW':        '304486301',
  'monkaS':      '302976485',
  'FeelsBadMan': '115386',
  'PauseChamp':  '309981248',
  'HYPERS':      '417993',
  'GlitchCat':   '64138',
  'HeyGuys':     '30259',
  'VoHiYo':      '81274',
};

/** Scans text for known emote names using Twitch's Unicode code point positions. */
export function parseDemoEmotes(text: string): ChatMessage['emotes'] {
  const emotes: Map<string, { id: string; positions: Array<{ start: number; end: number }> }> = new Map();

  for (const [name, id] of Object.entries(TWITCH_EMOTE_MAP)) {
    let searchFrom = 0;
    while (true) {
      const idx = text.indexOf(name, searchFrom);
      if (idx === -1) break;
      // Ensure word boundary: prev char must not be alphanumeric
      const prevOk = idx === 0 || !/\w/.test(text[idx - 1]);
      const nextOk = idx + name.length >= text.length || !/\w/.test(text[idx + name.length]);
      if (prevOk && nextOk) {
        if (!emotes.has(id)) emotes.set(id, { id, positions: [] });
        const start = [...text.slice(0, idx)].length;
        emotes.get(id)!.positions.push({ start, end: start + [...name].length - 1 });
      }
      searchFrom = idx + 1;
    }
  }

  return Array.from(emotes.values());
}

export function applyDemoMessageOverrides(
  base: ChatMessage,
  overrides: Partial<ChatMessage>,
): ChatMessage {
  const message = overrides.message ?? base.message;
  const emotes = overrides.emotes
    ?? (overrides.message === undefined ? base.emotes : parseDemoEmotes(message));

  return { ...base, ...overrides, message, emotes };
}

/** Helper to build a demo message with auto-parsed emotes */
function make(
  id: string,
  username: string,
  displayName: string,
  color: string,
  message: string,
  badges: ChatMessage['badges'],
  opts: Partial<Pick<ChatMessage, 'isSubscriber' | 'isMod' | 'isVip' | 'isBroadcaster' | 'isAction' | 'systemEvent' | 'subTier' | 'subMonths' | 'bitsAmount' | 'giftCount'>> = {},
  ageMs = 0,
): ChatMessage {
  return {
    id,
    username,
    displayName,
    color,
    message,
    badges,
    emotes: parseDemoEmotes(message),
    timestamp: Date.now() - ageMs,
    isSubscriber: false,
    isMod: false,
    isVip: false,
    isBroadcaster: false,
    isAction: false,
    ...opts,
  };
}

// ─── Seed messages shown at rest in static demo ──────────────────────────────────────
export const DEMO_MESSAGES: ChatMessage[] = [
  // Новая подписка Tier 1
  make('demo_1', 'streamer_fan_2025', 'StreamerFan2025', '#FF4500',
    'Привет всем! Отличный стрим сегодня PogChamp',
    [{ type: 'subscriber', version: '1' }],
    { isSubscriber: true, systemEvent: 'sub', subTier: 1 }, 120000),

  // Сообщение модератора
  make('demo_2', 'chat_moderator', 'ChatModerator', '#00FF7F',
    'Gg! Это лучший момент за всю трансляцию LUL',
    [{ type: 'moderator', version: '1' }], { isMod: true }, 90000),

  // Продление подписки Tier 2 на 6 месяцев
  make('demo_3', 'loyal_sub', 'LoyalSub', '#9146FF',
    'Не могу не поддержать! Kreygasm',
    [{ type: 'subscriber', version: '6' }],
    { isSubscriber: true, systemEvent: 'resub', subTier: 2, subMonths: 6 }, 70000),

  // Обычный зритель
  make('demo_4', 'cool_chatter', 'CoolChatter', '#1E90FF',
    'Смотрю уже 3 часа ResidentSleeper KEKW',
    [], {}, 55000),

  // Сообщение стримера
  make('demo_5', 'the_broadcaster', 'TheBroadcaster', '#FFD700',
    'Спасибо за вашу поддержку, дорогой чат! HeyGuys',
    [{ type: 'broadcaster', version: '1' }], { isBroadcaster: true }, 40000),

  // Массовый подарок сабов (10 штук — запускает легендарный стиль)
  make('demo_6', 'big_gifter', 'BigGifter', '#FF69B4',
    'Подарил 10 подписок чату! PogChamp',
    [{ type: 'sub-gifter', version: '10' }],
    { isSubscriber: true, systemEvent: 'massgift', giftCount: 10 }, 25000),

  // Bits донат (Gold tier: 1000 bits)
  make('demo_7', 'bits_donor', 'BitsDonor', '#FFB900',
    'Спасибо за стрим, продолжай в том же духе!',
    [],
    { systemEvent: 'bits', bitsAmount: 1000 }, 10000),

  // /me сообщение
  make('demo_8', 'action_user', 'ActionUser', '#5F9EA0',
    'наблюдает за стримом с огромным удовольствием VoHiYo',
    [], { isAction: true }, 5000),
];

// ─── Large message pool for the live simulation engine ───────────────────────
interface SimMessage {
  username: string;
  displayName: string;
  color: string;
  rawMessage: string;
  badges: ChatMessage['badges'];
  isSubscriber: boolean;
  isMod: boolean;
  isVip: boolean;
  isBroadcaster: boolean;
  isAction: boolean;
}

const SIMULATION_POOL: SimMessage[] = [
  { username: 'pogmaster9000', displayName: 'PogMaster9000', color: '#FF4500', rawMessage: 'PogChamp PogChamp PogChamp', badges: [], isSubscriber: false, isMod: false, isVip: false, isBroadcaster: false, isAction: false },
  { username: 'kappaking', displayName: 'KappaKing', color: '#DAA520', rawMessage: 'Kappa / Kappa / Kappa', badges: [], isSubscriber: false, isMod: false, isVip: false, isBroadcaster: false, isAction: false },
  { username: 'lulmaster', displayName: 'LULmaster', color: '#9ACD32', rawMessage: 'Этот момент просто убил LUL LUL', badges: [], isSubscriber: false, isMod: false, isVip: false, isBroadcaster: false, isAction: false },
  { username: 'sub_elite', displayName: 'SubElite', color: '#9146FF', rawMessage: '3 месяца подписки! Kreygasm', badges: [{ type: 'subscriber', version: '3' }], isSubscriber: true, isMod: false, isVip: false, isBroadcaster: false, isAction: false },
  { username: 'mod_chat', displayName: 'ModChat', color: '#00FF7F', rawMessage: 'Всем добро пожаловать! HeyGuys', badges: [{ type: 'moderator', version: '1' }], isSubscriber: false, isMod: true, isVip: false, isBroadcaster: false, isAction: false },
  { username: 'sleepyviewer', displayName: 'SleepyViewer', color: '#5F9EA0', rawMessage: 'ResidentSleeper ...когда же конец', badges: [], isSubscriber: false, isMod: false, isVip: false, isBroadcaster: false, isAction: false },
  { username: 'hype_train', displayName: 'HypeTrain', color: '#FF69B4', rawMessage: 'ГАЙПППП! HYPERS HYPERS HYPERS', badges: [{ type: 'subscriber', version: '1' }], isSubscriber: true, isMod: false, isVip: false, isBroadcaster: false, isAction: false },
  { username: 'vip_regular', displayName: 'VIPRegular', color: '#FF7F50', rawMessage: 'Каждый день смотрю тебя VoHiYo', badges: [{ type: 'vip', version: '1' }], isSubscriber: false, isMod: false, isVip: true, isBroadcaster: false, isAction: false },
  { username: 'random_chatter', displayName: 'RandomChatter', color: '#1E90FF', rawMessage: 'Какой скилл! WutFace', badges: [], isSubscriber: false, isMod: false, isVip: false, isBroadcaster: false, isAction: false },
  { username: 'gifter_supreme', displayName: 'GifterSupreme', color: '#FFD700', rawMessage: 'Подарил подписку 5 зрителям! PogChamp', badges: [{ type: 'sub-gifter', version: '5' }], isSubscriber: true, isMod: false, isVip: false, isBroadcaster: false, isAction: false },
  { username: 'feels_guy', displayName: 'FeelsGuy', color: '#B22222', rawMessage: 'FeelsBadMan когда стрим заканчивается', badges: [], isSubscriber: false, isMod: false, isVip: false, isBroadcaster: false, isAction: false },
  { username: 'monka_stare', displayName: 'MonkaStare', color: '#8A2BE2', rawMessage: 'monkaS этот момент напряжённый', badges: [], isSubscriber: false, isMod: false, isVip: false, isBroadcaster: false, isAction: false },
  { username: 'ez_clapper', displayName: 'EZClapper', color: '#2E8B57', rawMessage: 'EZ победа как обычно', badges: [], isSubscriber: false, isMod: false, isVip: false, isBroadcaster: false, isAction: false },
  { username: 'kekw_guy', displayName: 'KEKWGuy', color: '#D2691E', rawMessage: 'KEKW KEKW KEKW я плачу от смеха', badges: [], isSubscriber: false, isMod: false, isVip: false, isBroadcaster: false, isAction: false },
  { username: 'chill_cat', displayName: 'ChillCat', color: '#5F9EA0', rawMessage: 'CoolCat стрим огонь как всегда', badges: [], isSubscriber: false, isMod: false, isVip: false, isBroadcaster: false, isAction: false },
  { username: 'bro_action', displayName: 'BroAction', color: '#4169E1', rawMessage: 'полностью поглощён стримом VoHiYo', badges: [], isSubscriber: false, isMod: false, isVip: false, isBroadcaster: false, isAction: true },
  { username: 'pause_man', displayName: 'PauseMan', color: '#DC143C', rawMessage: 'PauseChamp... что сейчас было', badges: [], isSubscriber: false, isMod: false, isVip: false, isBroadcaster: false, isAction: false },
  { username: 'hype_cat', displayName: 'HypeCat', color: '#FF1493', rawMessage: 'GlitchCat стрим буквально глитч', badges: [], isSubscriber: false, isMod: false, isVip: false, isBroadcaster: false, isAction: false },
  { username: 'trihard7', displayName: 'TriHard7', color: '#8B0000', rawMessage: 'TriHard ХОЧУ ВЫИГРАТЬ', badges: [{ type: 'subscriber', version: '2' }], isSubscriber: true, isMod: false, isVip: false, isBroadcaster: false, isAction: false },
  { username: 'bible_fan', displayName: 'BibleFan', color: '#696969', rawMessage: 'BibleThump Не плачу, просто пот в глаза попал', badges: [], isSubscriber: false, isMod: false, isVip: false, isBroadcaster: false, isAction: false },
];

let simCounter = 0;
export function getRandomDemoMessage(): ChatMessage {
  const template = SIMULATION_POOL[Math.floor(Math.random() * SIMULATION_POOL.length)];
  const id = `sim_${Date.now()}_${simCounter++}`;
  return {
    ...template,
    id,
    message: template.rawMessage,
    emotes: parseDemoEmotes(template.rawMessage),
    timestamp: Date.now(),
  };
}

// ─── Special event factory for Configurator quick-inject buttons ────────────────────────
let specialCounter = 0;

export function makeSpecialEvent(type: SystemEventType): ChatMessage {
  const id = `special_${Date.now()}_${specialCounter++}`;
  const now = Date.now();

  switch (type) {
    case 'sub':
      return { id, username: 'new_subscriber', displayName: 'NewSubscriber', color: '#c45cf6', message: 'Спасибо за поддержку! PogChamp', badges: [{ type: 'subscriber', version: '1' }], emotes: parseDemoEmotes('Спасибо за поддержку! PogChamp'), timestamp: now, isSubscriber: true, isMod: false, isVip: false, isBroadcaster: false, isAction: false, systemEvent: 'sub', subTier: 1 };

    case 'resub':
      return { id, username: 'loyal_viewer', displayName: 'LoyalViewer', color: '#5b4fff', message: 'Ещё 6 месяцев с вами! Kreygasm', badges: [{ type: 'subscriber', version: '6' }], emotes: parseDemoEmotes('Ещё 6 месяцев с вами! Kreygasm'), timestamp: now, isSubscriber: true, isMod: false, isVip: false, isBroadcaster: false, isAction: false, systemEvent: 'resub', subTier: 2, subMonths: 6 };

    case 'giftsub':
      return { id, username: 'friendly_gifter', displayName: 'FriendlyGifter', color: '#ff69b4', message: 'Взял и подарил! HeyGuys', badges: [{ type: 'sub-gifter', version: '1' }], emotes: parseDemoEmotes('Взял и подарил! HeyGuys'), timestamp: now, isSubscriber: true, isMod: false, isVip: false, isBroadcaster: false, isAction: false, systemEvent: 'giftsub', giftCount: 1 };

    case 'massgift':
      return { id, username: 'mega_gifter', displayName: 'MegaGifter', color: '#ffd700', message: 'Подарил 10 подписок чату! PogChamp', badges: [{ type: 'sub-gifter', version: '10' }], emotes: parseDemoEmotes('Подарил 10 подписок чату! PogChamp'), timestamp: now, isSubscriber: true, isMod: false, isVip: false, isBroadcaster: false, isAction: false, systemEvent: 'massgift', giftCount: 10 };

    case 'bits':
      return { id, username: 'generous_cheer', displayName: 'GenerousCheer', color: '#00d2ff', message: 'Спасибо за стрим! Очень круто!', badges: [], emotes: [], timestamp: now, isSubscriber: false, isMod: false, isVip: false, isBroadcaster: false, isAction: false, systemEvent: 'bits', bitsAmount: 1000 };

    case 'raid':
      return { id, username: 'friendly_raider', displayName: 'FriendlyRaider', color: '#00d2ff', message: 'Привёл 25 зрителей! Привет чату!', badges: [], emotes: [], timestamp: now, isSubscriber: false, isMod: false, isVip: false, isBroadcaster: false, isAction: false, systemEvent: 'raid' };

    default:
      return getRandomDemoMessage();
  }
}
