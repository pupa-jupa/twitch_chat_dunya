import { ChatMessage, SystemEventType } from '../types/chat';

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

const EMOTE_PATTERNS = Object.entries(TWITCH_EMOTE_MAP).map(([name, id]) => ({
  pattern: new RegExp('\\b' + name + '\\b', 'g'), id,
}));

export function parseDemoEmotes(text: string): ChatMessage['emotes'] {
  const emotes = new Map<string, ChatMessage['emotes'][number]>();
  for (const { pattern, id } of EMOTE_PATTERNS) {
    let cursor = 0, offset = 0;
    for (const match of text.matchAll(pattern)) {
      const start = offset + [...text.slice(cursor, match.index)].length;
      cursor = match.index + match[0].length;
      offset = start + match[0].length;
      if (!emotes.has(id)) emotes.set(id, { id, positions: [] });
      emotes.get(id)!.positions.push({ start, end: offset - 1 });
    }
  }
  return [...emotes.values()];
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

type DemoOptions = Partial<Pick<ChatMessage, 'isSubscriber' | 'isMod' | 'isVip' | 'isBroadcaster' | 'isAction' |
  'systemEvent' | 'subTier' | 'subMonths' | 'bitsAmount' | 'giftCount'>>;
type DemoTemplate = [username: string, displayName: string, color: string, message: string, badges: ChatMessage['badges'], options?: DemoOptions];

function make(
  id: string,
  username: string,
  displayName: string,
  color: string,
  message: string,
  badges: ChatMessage['badges'],
  opts: DemoOptions = {},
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

export const DEMO_MESSAGES: ChatMessage[] = [
  make('demo_1', 'streamer_fan_2025', 'StreamerFan2025', '#FF4500',
    'Привет всем! Отличный стрим сегодня PogChamp',
    [{ type: 'subscriber', version: '1' }],
    { isSubscriber: true, systemEvent: 'sub', subTier: 1 }, 120000),

  make('demo_2', 'chat_moderator', 'ChatModerator', '#00FF7F',
    'Gg! Это лучший момент за всю трансляцию LUL',
    [{ type: 'moderator', version: '1' }], { isMod: true }, 90000),

  make('demo_3', 'loyal_sub', 'LoyalSub', '#9146FF',
    'Не могу не поддержать! Kreygasm',
    [{ type: 'subscriber', version: '6' }],
    { isSubscriber: true, systemEvent: 'resub', subTier: 2, subMonths: 6 }, 70000),

  make('demo_4', 'cool_chatter', 'CoolChatter', '#1E90FF',
    'Смотрю уже 3 часа ResidentSleeper KEKW',
    [], {}, 55000),

  make('demo_5', 'the_broadcaster', 'TheBroadcaster', '#FFD700',
    'Спасибо за вашу поддержку, дорогой чат! HeyGuys',
    [{ type: 'broadcaster', version: '1' }], { isBroadcaster: true }, 40000),

  make('demo_6', 'big_gifter', 'BigGifter', '#FF69B4',
    'Подарил 10 подписок чату! PogChamp',
    [{ type: 'sub-gifter', version: '10' }],
    { isSubscriber: true, systemEvent: 'massgift', giftCount: 10 }, 25000),

  make('demo_7', 'bits_donor', 'BitsDonor', '#FFB900',
    'Спасибо за стрим, продолжай в том же духе!',
    [],
    { systemEvent: 'bits', bitsAmount: 1000 }, 10000),

  make('demo_8', 'action_user', 'ActionUser', '#5F9EA0',
    'наблюдает за стримом с огромным удовольствием VoHiYo',
    [], { isAction: true }, 5000),
];

const CAT_DEMO_MESSAGES: ChatMessage[] = [
  make('cat_rose', 'frombebe', 'frombebe', '#ff8ca7', 'ЧУВААААК', []),
  make('cat_pearl', 'aoihinodevt', 'AoiHinodeVT', '#ff7347', 'Такая милахааа',
    [{ type: 'broadcaster', version: '1' }], { isBroadcaster: true }),
  make('cat_peach', '4ouhuk53', '4ouhuk53', '#ffb388', 'ЧУВАААААААК', []),
  make('cat_mint', 'q03b5q', 'q03b5q', '#6ddbc6', '+250 бб', []),
];

const SIMULATION_POOL: DemoTemplate[] = [
  ['pogmaster9000', 'PogMaster9000', '#FF4500', 'PogChamp PogChamp PogChamp', []],
  ['kappaking', 'KappaKing', '#DAA520', 'Kappa / Kappa / Kappa', []],
  ['lulmaster', 'LULmaster', '#9ACD32', 'Этот момент просто убил LUL LUL', []],
  ['sub_elite', 'SubElite', '#9146FF', '3 месяца подписки! Kreygasm', [{ type: 'subscriber', version: '3' }], { isSubscriber: true }],
  ['mod_chat', 'ModChat', '#00FF7F', 'Всем добро пожаловать! HeyGuys', [{ type: 'moderator', version: '1' }], { isMod: true }],
  ['sleepyviewer', 'SleepyViewer', '#5F9EA0', 'ResidentSleeper ...когда же конец', []],
  ['hype_train', 'HypeTrain', '#FF69B4', 'ГАЙПППП! HYPERS HYPERS HYPERS', [{ type: 'subscriber', version: '1' }], { isSubscriber: true }],
  ['vip_regular', 'VIPRegular', '#FF7F50', 'Каждый день смотрю тебя VoHiYo', [{ type: 'vip', version: '1' }], { isVip: true }],
  ['random_chatter', 'RandomChatter', '#1E90FF', 'Какой скилл! WutFace', []],
  ['gifter_supreme', 'GifterSupreme', '#FFD700', 'Подарил подписку 5 зрителям! PogChamp', [{ type: 'sub-gifter', version: '5' }], { isSubscriber: true }],
  ['feels_guy', 'FeelsGuy', '#B22222', 'FeelsBadMan когда стрим заканчивается', []],
  ['monka_stare', 'MonkaStare', '#8A2BE2', 'monkaS этот момент напряжённый', []],
  ['ez_clapper', 'EZClapper', '#2E8B57', 'EZ победа как обычно', []],
  ['kekw_guy', 'KEKWGuy', '#D2691E', 'KEKW KEKW KEKW я плачу от смеха', []],
  ['chill_cat', 'ChillCat', '#5F9EA0', 'CoolCat стрим огонь как всегда', []],
  ['bro_action', 'BroAction', '#4169E1', 'полностью поглощён стримом VoHiYo', [], { isAction: true }],
  ['pause_man', 'PauseMan', '#DC143C', 'PauseChamp... что сейчас было', []],
  ['hype_cat', 'HypeCat', '#FF1493', 'GlitchCat стрим буквально глитч', []],
  ['trihard7', 'TriHard7', '#8B0000', 'TriHard ХОЧУ ВЫИГРАТЬ', [{ type: 'subscriber', version: '2' }], { isSubscriber: true }],
  ['bible_fan', 'BibleFan', '#696969', 'BibleThump Не плачу, просто пот в глаза попал', []],
];

const EVENTS: Record<NonNullable<SystemEventType>, DemoTemplate> = {
  sub: ['new_subscriber', 'NewSubscriber', '#c45cf6', 'Спасибо за поддержку! PogChamp', [{ type: 'subscriber', version: '1' }], { isSubscriber: true, systemEvent: 'sub', subTier: 1 }],
  resub: ['loyal_viewer', 'LoyalViewer', '#5b4fff', 'Ещё 6 месяцев с вами! Kreygasm', [{ type: 'subscriber', version: '6' }], { isSubscriber: true, systemEvent: 'resub', subTier: 2, subMonths: 6 }],
  giftsub: ['friendly_gifter', 'FriendlyGifter', '#ff69b4', 'Взял и подарил! HeyGuys', [{ type: 'sub-gifter', version: '1' }], { isSubscriber: true, systemEvent: 'giftsub', giftCount: 1 }],
  massgift: ['mega_gifter', 'MegaGifter', '#ffd700', 'Подарил 10 подписок чату! PogChamp', [{ type: 'sub-gifter', version: '10' }], { isSubscriber: true, systemEvent: 'massgift', giftCount: 10 }],
  bits: ['generous_cheer', 'GenerousCheer', '#00d2ff', 'Спасибо за стрим! Очень круто!', [], { systemEvent: 'bits', bitsAmount: 1000 }],
  raid: ['friendly_raider', 'FriendlyRaider', '#00d2ff', 'Привёл 25 зрителей! Привет чату!', [], { systemEvent: 'raid' }],
};

let sequence = 0;

export function makeCatDemo(): ChatMessage[] {
  const timestamp = Date.now();
  return CAT_DEMO_MESSAGES.map(m => ({ ...m, id: `${m.id}_${sequence++}`, timestamp }));
}

export function getRandomDemoMessage(): ChatMessage {
  const template = SIMULATION_POOL[Math.floor(Math.random() * SIMULATION_POOL.length)];
  return make(`sim_${Date.now()}_${sequence++}`, ...template);
}

export function makeSpecialEvent(type: SystemEventType): ChatMessage {
  return type ? make(`special_${Date.now()}_${sequence++}`, ...EVENTS[type]) : getRandomDemoMessage();
}

export function makePreviewMessage(text: string, overrides?: Partial<ChatMessage>): ChatMessage {
  const base = make(`custom_${Date.now()}_${sequence++}`, 'you', 'You', '#9146ff', text, []);
  return overrides ? applyDemoMessageOverrides(base, overrides) : base;
}
