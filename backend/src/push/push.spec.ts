import { answerMessage, friendMessage, incomingMessage } from './push-messages.js';
import { isPushEndpoint, readSubscription } from './push-subscription.js';
import type { WorkSnapshot } from '../social/social-data.js';

const work = {
  type: 'film',
  title: 'Анора',
  artist: null,
  author: null,
  director: 'Шон Бейкер',
  genre: null,
  customCategoryName: null,
} as unknown as WorkSnapshot;

describe('Push messages', () => {
  it('invites to a joint plan with the verb and the date', () => {
    expect(
      incomingMessage('joint_plan', 'Маша', { ...work, plannedDate: '2027-01-10' }, 'r1'),
    ).toEqual({
      kind: 'companions',
      message: {
        title: 'Маша',
        body: 'Зовёт тебя посмотреть вместе: «Анора», 10 января',
        url: '/notifications',
        tag: 'invitation:r1',
      },
    });
  });

  it('files advice and its answers under «Советы», invitations under «С кем»', () => {
    expect(incomingMessage('recommendation', 'Маша', work, 'r').kind).toBe('advice');
    expect(incomingMessage('companion', 'Маша', work, 'r').kind).toBe('companions');
    expect(answerMessage('recommendation', 'completed', 'Маша', work, 'r')?.kind).toBe('advice');
    expect(answerMessage('joint_plan', 'accepted', 'Маша', work, 'r')?.message.body).toBe(
      'Приглашение принято: «Анора» теперь и в этих планах',
    );
    expect(friendMessage('request', 'Маша', 'u').kind).toBe('friends');
  });

  it('never pushes a declined or cancelled answer', () => {
    for (const outcome of ['declined', 'cancelled', 'unfriended', null])
      expect(answerMessage('recommendation', outcome, 'Маша', work, 'r')).toBeNull();
  });
});

describe('Push subscriptions', () => {
  const keys = { p256dh: 'BOr3qR2x_key-1', auth: 'aGVsbG8' };

  it.each([
    'https://fcm.googleapis.com/fcm/send/abc',
    'https://updates.push.services.mozilla.com/wpush/v2/abc',
    'https://web.push.apple.com/QABC',
    'https://wns2-par02p.notify.windows.com/w/?token=abc',
  ])('accepts a real push service: %s', (endpoint) => {
    expect(readSubscription({ endpoint, keys })).toEqual({ endpoint, ...keys });
  });

  it.each([
    'http://fcm.googleapis.com/fcm/send/abc',
    'https://127.0.0.1/admin',
    'https://database:5432/',
    'https://fcm.googleapis.com.evil.example/x',
    'https://evilpush.apple.com.example/x',
    'https://user:pass@fcm.googleapis.com/x',
    'https://fcm.googleapis.com:8443/x',
  ])('refuses anything else, so the server never calls it: %s', (endpoint) => {
    expect(isPushEndpoint(endpoint)).toBe(false);
    expect(() => readSubscription({ endpoint, keys })).toThrow();
  });

  it('refuses malformed keys', () => {
    expect(() =>
      readSubscription({
        endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
        keys: { p256dh: 'not base64!', auth: 'x' },
      }),
    ).toThrow();
  });
});
