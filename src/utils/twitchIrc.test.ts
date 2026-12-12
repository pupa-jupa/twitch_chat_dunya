import { describe, expect, it } from 'vitest';
import { parseIRCLine, parseEmotes, toChatMessage } from './twitchIrc';

describe('Twitch IRC decoding', () => {
  it('preserves equals and decodes IRCv3 escaped tag values', () => {
    expect(parseIRCLine('@display-name=User\\sName;value=a=b\\:c\\\\d\\n :login!login@host PRIVMSG #test : text  ')?.tags)
      .toEqual({ 'display-name': 'User Name', value: 'a=b;c\\d\n' });
    expect(parseIRCLine(':login!login@host PRIVMSG #test : text  ')?.params).toEqual(['#test', ' text  ']);
  });

  it('ignores invalid emote fragments while preserving valid positions', () => {
    expect(parseEmotes('broken/25:0-4,x-y,9-3/88:6-10', 11)).toEqual([
      { id: '25', positions: [{ start: 0, end: 4 }] },
      { id: '88', positions: [{ start: 6, end: 10 }] },
    ]);
  });

  it('uses the prefix login for identity and preserves the localized display name', () => {
    const message = toChatMessage(parseIRCLine('@display-name=ユーザー;id=one;tmi-sent-ts=1507246572675 :actual_login!actual_login@host PRIVMSG #test :Hello')!, 999, 'fallback');
    expect(message).toMatchObject({ id: 'one', username: 'actual_login', displayName: 'ユーザー', timestamp: 1507246572675 });
  });

  it('accepts the last representable millisecond as a server timestamp', () => {
    const parsed = parseIRCLine('@tmi-sent-ts=8640000000000000 :alice!a@host PRIVMSG #test :Hello')!;
    expect(toChatMessage(parsed, 999, 'fallback')).toMatchObject({ serverTimed: true, timestamp: 8_640_000_000_000_000 });
  });

  it('strips ACTION framing without shifting relative emote positions', () => {
    const message = toChatMessage(parseIRCLine('@display-name=Alice;emotes=25:0-4 :alice!alice@host PRIVMSG #test :\u0001ACTION Kappa\u0001')!, 999, 'fallback');
    expect(message).toMatchObject({ message: 'Kappa', isAction: true, emotes: [{ id: '25', positions: [{ start: 0, end: 4 }] }] });
  });

  it('maps Bits and supported USERNOTICE subscription metadata', () => {
    const bits = toChatMessage(parseIRCLine('@bits=100;id=bits :alice!alice@host PRIVMSG #test :cheer100')!, 999, 'fallback');
    expect(bits).toMatchObject({ systemEvent: 'bits', bitsAmount: 100 });
    const sub = toChatMessage(parseIRCLine('@login=alice;display-name=Alice;msg-id=resub;msg-param-sub-plan=3000;msg-param-cumulative-months=6;system-msg=Alice\\shas\\ssubscribed :tmi.twitch.tv USERNOTICE #test')!, 999, 'fallback');
    expect(sub).toMatchObject({ username: 'alice', systemEvent: 'resub', subTier: 3, subMonths: 6, message: 'Alice has subscribed' });
  });

  it.each([['subgift', 'giftsub', 1], ['submysterygift', 'massgift', 5], ['raid', 'raid', undefined]])('maps notice %s', (notice, event, count) => {
    const message = toChatMessage(parseIRCLine(`@login=alice;msg-id=${notice};msg-param-mass-gift-count=5;system-msg=Event :tmi.twitch.tv USERNOTICE #test`)!, 999, 'fallback');
    expect(message?.systemEvent).toBe(event);
    expect(message?.giftCount).toBe(count);
  });

  it('ignores unsupported notices and non-message commands', () => {
    expect(toChatMessage(parseIRCLine('@msg-id=unraid :tmi.twitch.tv USERNOTICE #test')!, 999, 'fallback')).toBeNull();
    expect(toChatMessage(parseIRCLine(':tmi.twitch.tv ROOMSTATE #test')!, 999, 'fallback')).toBeNull();
    expect(toChatMessage(parseIRCLine('@msg-id=toString :tmi.twitch.tv USERNOTICE #test')!, 999, 'fallback')).toBeNull();
  });
});
