import { BadRequestException } from '@nestjs/common';

// The server POSTs to a subscription's endpoint, so only real push services are accepted:
// an arbitrary URL would let anyone make the server call internal addresses.
const PUSH_HOSTS = [
  'fcm.googleapis.com',
  'updates.push.services.mozilla.com',
  '.push.apple.com',
  '.notify.windows.com',
];
const BASE64URL = /^[A-Za-z0-9_-]+={0,2}$/;

export interface PushSubscriptionInput {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export function isPushEndpoint(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 2000) return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  return (
    url.protocol === 'https:' &&
    !url.username &&
    !url.password &&
    (url.port === '' || url.port === '443') &&
    PUSH_HOSTS.some((host) =>
      host.startsWith('.') ? url.hostname.endsWith(host) : url.hostname === host,
    )
  );
}

/** PushSubscription.toJSON() from the browser: `{ endpoint, keys: { p256dh, auth } }`. */
export function readSubscription(body: unknown): PushSubscriptionInput {
  const value = (body ?? {}) as Record<string, unknown>;
  const keys = (value.keys ?? {}) as Record<string, unknown>;
  if (
    !isPushEndpoint(value.endpoint) ||
    typeof keys.p256dh !== 'string' ||
    typeof keys.auth !== 'string' ||
    keys.p256dh.length > 200 ||
    keys.auth.length > 100 ||
    !BASE64URL.test(keys.p256dh) ||
    !BASE64URL.test(keys.auth)
  )
    throw new BadRequestException('Некорректная подписка на уведомления');
  return { endpoint: value.endpoint, p256dh: keys.p256dh, auth: keys.auth };
}
