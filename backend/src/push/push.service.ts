import { Injectable, Logger } from '@nestjs/common';
import webpush from 'web-push';
import { PrismaService } from '../prisma/prisma.service.js';
import { personName, publicUserSelect, readSnapshot } from '../social/social-data.js';
import {
  answerMessage,
  friendMessage,
  incomingMessage,
  type PushKind,
  type PushMessage,
} from './push-messages.js';
import type { PushSubscriptionInput } from './push-subscription.js';

const preferenceField = {
  advice: 'pushAdvice',
  companions: 'pushCompanions',
  friends: 'pushFriends',
} as const;
export type PushPreferences = Record<PushKind, boolean>;

/**
 * Web Push to the user's devices (2026-12-26). Sending never blocks or fails the request that
 * caused it: callers fire it after their transaction commits. Without VAPID keys it is off.
 */
@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);
  readonly publicKey: string | null;

  constructor(private readonly prisma: PrismaService) {
    const publicKey = process.env.VAPID_PUBLIC_KEY?.trim();
    const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
    this.publicKey = publicKey && privateKey ? publicKey : null;
    if (this.publicKey && privateKey)
      webpush.setVapidDetails(vapidSubject(), this.publicKey, privateKey);
  }

  async settings(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { pushAdvice: true, pushCompanions: true, pushFriends: true },
    });
    return {
      publicKey: this.publicKey,
      preferences: {
        advice: user.pushAdvice,
        companions: user.pushCompanions,
        friends: user.pushFriends,
      } satisfies PushPreferences,
    };
  }

  async updatePreferences(userId: string, value: Partial<PushPreferences>) {
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        pushAdvice: value.advice,
        pushCompanions: value.companions,
        pushFriends: value.friends,
      },
    });
    return (await this.settings(userId)).preferences;
  }

  /** A device belongs to whoever subscribed it last: signing in as someone else moves it. */
  async subscribe(userId: string, input: PushSubscriptionInput) {
    await this.prisma.pushSubscription.upsert({
      where: { endpoint: input.endpoint },
      create: { userId, ...input },
      update: { userId, p256dh: input.p256dh, auth: input.auth },
    });
  }

  async isSubscribed(userId: string, endpoint: string) {
    return Boolean(
      await this.prisma.pushSubscription.findFirst({
        where: { userId, endpoint },
        select: { id: true },
      }),
    );
  }

  async unsubscribe(userId: string, endpoint: string) {
    await this.prisma.pushSubscription.deleteMany({ where: { userId, endpoint } });
  }

  /** New advice or invitations, by Recommendation ids: to their recipients. */
  incoming(ids: string[]) {
    if (!ids.length) return;
    this.fire(async () => {
      const rows = await this.prisma.recommendation.findMany({
        where: { id: { in: ids }, handledAt: null },
        include: { sender: { select: publicUserSelect } },
      });
      for (const row of rows) {
        const { kind, message } = incomingMessage(
          row.kind,
          personName(row.sender),
          readSnapshot(row.snapshot),
          row.id,
        );
        await this.send(row.recipientId, kind, message);
      }
    });
  }

  /** Answers to sent advice or invitations, by Recommendation ids: to their senders. */
  answered(ids: string[]) {
    if (!ids.length) return;
    this.fire(async () => {
      const rows = await this.prisma.recommendation.findMany({
        where: { id: { in: ids } },
        include: { recipient: { select: publicUserSelect } },
      });
      for (const row of rows) {
        const push = answerMessage(
          row.kind,
          row.outcome,
          personName(row.recipient),
          readSnapshot(row.snapshot),
          row.id,
        );
        if (push) await this.send(row.senderId, push.kind, push.message);
      }
    });
  }

  /** A friend request (to its recipient) or an accepted one (to the requester). */
  friend(event: 'request' | 'accepted', fromId: string, toId: string) {
    this.fire(async () => {
      const from = await this.prisma.user.findUnique({
        where: { id: fromId },
        select: publicUserSelect,
      });
      if (!from) return;
      const { kind, message } = friendMessage(event, personName(from), from.id);
      await this.send(toId, kind, message);
    });
  }

  private fire(task: () => Promise<void>) {
    if (!this.publicKey) return;
    void task().catch((error: unknown) =>
      this.logger.warn(`Push не отправлен: ${String(error)}`),
    );
  }

  private async send(userId: string, kind: PushKind, message: PushMessage) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, blockedAt: null, [preferenceField[kind]]: true },
      select: { pushSubscriptions: true },
    });
    if (!user) return;
    const payload = JSON.stringify(message);
    await Promise.all(
      user.pushSubscriptions.map(async (subscription) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: subscription.endpoint,
              keys: { p256dh: subscription.p256dh, auth: subscription.auth },
            },
            payload,
            { TTL: 24 * 60 * 60, urgency: 'normal' },
          );
        } catch (error) {
          const status = (error as { statusCode?: number }).statusCode;
          // The browser dropped the subscription (uninstalled, permission revoked).
          if (status === 404 || status === 410)
            await this.prisma.pushSubscription.deleteMany({
              where: { id: subscription.id },
            });
          else throw error;
        }
      }),
    );
  }
}

// Push services need a contact: VAPID_SUBJECT, else the app's https address.
function vapidSubject() {
  const subject = process.env.VAPID_SUBJECT?.trim();
  if (subject) return subject;
  const app = process.env.PUBLIC_APP_URL ?? '';
  return app.startsWith('https://') ? app : 'mailto:push@aftertaste.invalid';
}
