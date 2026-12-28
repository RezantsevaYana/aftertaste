import { assertEntryImages } from '../media/image-data.js';
import {
  futureDateMessage,
  isFutureImpression,
  validateEntry,
} from '../catalog/entry.js';
import { completeAdvice, positiveOutcomes } from './advice.js';
import { entryCreateData } from '../catalog/entry-data.js';
import {
  defaultCategoryEnabled,
  loadBuiltInCategories,
} from '../account/categories.js';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { normalizeCategoryName } from '../account/categories.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  categoryKey,
  entryPhotos,
  companionSnapshot,
  invitedTo,
  readCompanions,
  type Companion,
  normalize,
  pair,
  personName,
  primaryPhoto,
  profilesOpen,
  publicUserSelect,
  readSnapshot,
  workKey,
  workSnapshot,
  type WorkSnapshot,
} from './social-data.js';

type Transaction = Prisma.TransactionClient;
// The recipient's own entry behind an answer: enough to show its rating publicly.
const ratedEntrySelect = {
  id: true,
  userId: true,
  type: true,
  status: true,
  rating: true,
  customCategoryId: true,
  user: { select: { categorySettings: true } },
} as const;
type RatedEntry = Prisma.EntryGetPayload<{ select: typeof ratedEntrySelect }>;
// A rating is public like on the owner's profile: done entry in an enabled category.
function readPublicRating(
  entry: RatedEntry | null,
  ownerId: string,
  defaults: { key: string; defaultEnabled: boolean }[],
) {
  if (!entry || entry.userId !== ownerId || entry.status !== 'done')
    return null;
  const key = categoryKey(entry);
  const enabled =
    entry.user?.categorySettings.find((item) => item.categoryKey === key)
      ?.enabled ??
    defaults.find((item) => item.key === key)?.defaultEnabled ??
    true;
  return enabled ? { id: entry.id, rating: entry.rating } : null;
}
type EntryPhotos = ReturnType<typeof entryPhotos>;
// «Взять фото» is on unless the client explicitly turns it off.
const wantsPhotos = (body: unknown) =>
  !(
    body &&
    typeof body === 'object' &&
    'withPhotos' in body &&
    body.withPhotos === false
  );

// Only what identifies a work: photos and reviews of a whole collection are never loaded for it.
const ownedWorkSelect = {
  id: true,
  status: true,
  socialKey: true,
  type: true,
  title: true,
  artist: true,
  author: true,
  director: true,
  customCategory: { select: { name: true } },
} as const;
type OwnedWork = Prisma.EntryGetPayload<{ select: typeof ownedWorkSelect }>;
// An impression wins over a plan of the same work.
function ownedWork(entries: OwnedWork[], key: string) {
  const matches = entries.filter(
    (entry) =>
      entry.socialKey === key ||
      workKey({
        ...entry,
        customCategoryName:
          entry.type === 'custom'
            ? (entry.customCategory?.name ?? 'Своя категория')
            : null,
      }) === key,
  );
  return matches.find((entry) => entry.status === 'done') ?? matches[0];
}
@Injectable()
export class SocialService {
  constructor(private readonly prisma: PrismaService) {}

  private async transaction<T>(
    action: (tx: Transaction) => Promise<T>,
  ): Promise<T> {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await this.prisma.$transaction(action, {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        });
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          ['P2034', 'P2002'].includes(error.code) &&
          attempt < 2
        )
          continue;
        throw error;
      }
    }
    throw new ConflictException('Данные изменились. Попробуй ещё раз.');
  }
  private async target(tx: Transaction, userId: string, targetId: string) {
    if (userId === targetId)
      throw new BadRequestException('Выбери другого человека');
    const target = await tx.user.findFirst({
      where: { id: targetId, blockedAt: null },
      select: publicUserSelect,
    });
    if (!target) throw new NotFoundException('Пользователь не найден');
    return target;
  }
  private async areFriends(tx: Transaction, a: string, b: string) {
    return Boolean(
      (await tx.friendship.findUnique({ where: { lowId_highId: pair(a, b) } }))
        ?.accepted,
    );
  }
  // Who may get advice or a «С кем» invitation: a friend; while profiles are open (demo mode)
  // also anyone who can be found in search. Hiding from search keeps strangers out.
  private async canReach(tx: Transaction, userId: string, targetId: string) {
    if (await this.areFriends(tx, userId, targetId)) return true;
    if (!profilesOpen()) return false;
    return Boolean(
      await tx.user.findFirst({
        where: { id: targetId, blockedAt: null, searchable: true },
        select: { id: true },
      }),
    );
  }
  // Received advice and invitations stay answerable while profiles are open, even from a stranger
  // who has since hidden from search; with friends-only access, only a friend's ones.
  private async mayAnswer(tx: Transaction, userId: string, senderId: string) {
    return profilesOpen() || this.areFriends(tx, userId, senderId);
  }
  async people(userId: string, query: string, tab: string, cursor?: string) {
    if (
      typeof query !== 'string' ||
      typeof tab !== 'string' ||
      (cursor !== undefined &&
        (typeof cursor !== 'string' || cursor.length > 80)) ||
      query.length > 100 ||
      !['search', 'friends', 'following', 'requests'].includes(tab)
    )
      throw new BadRequestException('Некорректный поиск');
    const [links, following] = await Promise.all([
      this.prisma.friendship.findMany({
        where: { OR: [{ lowId: userId }, { highId: userId }] },
      }),
      this.prisma.follow.findMany({ where: { followerId: userId } }),
    ]);
    const linkedId = (link: (typeof links)[number]) =>
      link.lowId === userId ? link.highId : link.lowId;
    const ids =
      tab === 'friends'
        ? links.filter((link) => link.accepted).map(linkedId)
        : tab === 'requests'
          ? links.filter((link) => !link.accepted).map(linkedId)
          : tab === 'following'
            ? following.map((link) => link.followingId)
            : null;
    const words = query.trim().replace(/^@/, '').split(/\s+/).filter(Boolean);
    const counts = {
      friends: links.filter((link) => link.accepted).length,
      following: following.length,
      // Only requests waiting for this user's answer; outgoing ones are counted separately.
      requests: links.filter(
        (link) => !link.accepted && link.requestedById !== userId,
      ).length,
      outgoing: links.filter(
        (link) => !link.accepted && link.requestedById === userId,
      ).length,
    };
    // An empty search lists everyone who allows being found: the community is still small.
    const users = await this.prisma.user.findMany({
      where: {
        id: { not: userId, ...(ids ? { in: ids } : {}) },
        blockedAt: null,
        ...(tab === 'search' ? { searchable: true } : {}),
        AND: words.map((word) => ({
          OR: [
            { firstName: { contains: word, mode: 'insensitive' } },
            { lastName: { contains: word, mode: 'insensitive' } },
            { handle: { contains: word, mode: 'insensitive' } },
          ],
        })),
      },
      select: publicUserSelect,
      orderBy: { id: 'asc' },
      take: 31,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    return {
      users: users.slice(0, 30).map((user) => {
        const link = links.find((item) => linkedId(item) === user.id);
        return {
          ...user,
          friend: Boolean(link?.accepted),
          request:
            !link || link.accepted
              ? null
              : link.requestedById === userId
                ? 'outgoing'
                : 'incoming',
          following: following.some((item) => item.followingId === user.id),
        };
      }),
      nextCursor: users.length > 30 ? users[29]!.id : null,
      counts,
    };
  }
  async friendship(
    userId: string,
    targetId: string,
    action: 'request' | 'accept' | 'remove',
  ) {
    await this.transaction(async (tx) => {
      await this.target(tx, userId, targetId);
      const key = pair(userId, targetId);
      const link = await tx.friendship.findUnique({
        where: { lowId_highId: key },
      });
      if (action === 'request') {
        if (!link)
          await tx.friendship.create({
            data: { ...key, requestedById: userId },
          });
        // A crossed request remains a request until its recipient explicitly accepts.
        return;
      }
      if (action === 'accept') {
        if (link?.accepted) return;
        if (!link || link.requestedById === userId)
          throw new BadRequestException('Входящей заявки нет');
        await tx.friendship.update({
          where: { lowId_highId: key },
          data: {
            accepted: true,
            acceptedAt: new Date(),
            requesterSeenAt: null,
          },
        });
        for (const [followerId, followingId] of [
          [userId, targetId],
          [targetId, userId],
        ]) {
          await tx.follow.upsert({
            where: {
              followerId_followingId: {
                followerId: followerId!,
                followingId: followingId!,
              },
            },
            create: { followerId: followerId!, followingId: followingId! },
            update: {},
          });
        }
      } else if (link) {
        await tx.friendship.delete({ where: { lowId_highId: key } });
        await tx.recommendation.updateMany({
          where: {
            handledAt: null,
            OR: [
              { senderId: userId, recipientId: targetId },
              { senderId: targetId, recipientId: userId },
            ],
          },
          data: { handledAt: new Date(), outcome: 'unfriended' },
        });
      }
    });
  }
  async follow(userId: string, targetId: string, enabled: boolean) {
    await this.transaction(async (tx) => {
      await this.target(tx, userId, targetId);
      if (enabled)
        await tx.follow.upsert({
          where: {
            followerId_followingId: {
              followerId: userId,
              followingId: targetId,
            },
          },
          create: { followerId: userId, followingId: targetId },
          update: {},
        });
      else
        await tx.follow.deleteMany({
          where: { followerId: userId, followingId: targetId },
        });
    });
  }

  async profile(userId: string, targetId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: targetId, blockedAt: null },
      select: {
        ...publicUserSelect,
        plansVisible: true,
        reviewDefault: true,
        categorySettings: true,
      },
    });
    if (!user) throw new NotFoundException('Пользователь не найден');
    const friend = await this.areFriends(this.prisma, userId, targetId);
    const link = await this.prisma.friendship.findUnique({
      where: { lowId_highId: pair(userId, targetId) },
    });
    const following = Boolean(
      await this.prisma.follow.findUnique({
        where: {
          followerId_followingId: { followerId: userId, followingId: targetId },
        },
      }),
    );
    // Friends' access, or everyone's while profiles are open.
    const shared = friend || profilesOpen();
    const canViewPlans = shared && user.plansVisible;
    const entries = await this.prisma.entry.findMany({
      where: { userId: targetId, ...(canViewPlans ? {} : { status: 'done' }) },
      include: { customCategory: true },
      orderBy: { createdAt: 'desc' },
    });
    const [defaults, owned, invitations] = await Promise.all([
      loadBuiltInCategories(this.prisma),
      this.prisma.entry.findMany({
        where: { userId },
        select: ownedWorkSelect,
      }),
      this.openInvitationsFrom(targetId, userId),
    ]);
    const safeEntries = entries
      .filter((entry) => {
        const setting = user.categorySettings.find(
          (item) => item.categoryKey === categoryKey(entry),
        );
        return (
          setting?.enabled ??
          defaults.find((item) => item.key === categoryKey(entry))
            ?.defaultEnabled ??
          true
        );
      })
      .map((entry) => ({
        ...this.readableEntry(
          entry,
          shared,
          user.categorySettings,
          user.reviewDefault,
        ),
        // What the viewer already has of this work: buttons depend on it.
        ownStatus:
          ownedWork(owned, workKey(workSnapshot(entry)))?.status ?? null,
        // The viewer was invited to this entry: the card says so, and its buttons answer it.
        invitation: invitations.get(entry.id) ?? null,
      }));
    const {
      plansVisible: _plans,
      reviewDefault: _reviews,
      categorySettings: _settings,
      ...person
    } = user;
    return {
      person: {
        ...person,
        friend,
        following,
        request:
          !link || link.accepted
            ? null
            : link.requestedById === userId
              ? 'outgoing'
              : 'incoming',
      },
      canViewPlans,
      entries: safeEntries,
    };
  }

  // Open invitations from the owner to the viewer, by the owner's entry, in the state they
  // live in: a joint plan while the entry is a plan, a «С кем» mark once it is done.
  private async openInvitationsFrom(
    ownerId: string,
    viewerId: string,
    entryId?: string,
  ) {
    const rows = await this.prisma.recommendation.findMany({
      where: {
        senderId: ownerId,
        recipientId: viewerId,
        handledAt: null,
        ...(entryId ? { entryId } : {}),
        OR: [
          { kind: 'companion', entry: { status: 'done' } },
          { kind: 'joint_plan', entry: { status: 'plan' } },
        ],
      },
      select: { id: true, kind: true, entryId: true },
    });
    return new Map(
      rows.map((row) => [
        row.entryId,
        {
          id: row.id,
          kind:
            row.kind === 'joint_plan'
              ? ('plan' as const)
              : ('impression' as const),
        },
      ]),
    );
  }

  private readableEntry(
    entry: Prisma.EntryGetPayload<{ include: { customCategory: true } }>,
    shared: boolean,
    settings: {
      categoryKey: string;
      reviewVisibility: 'private' | 'friends';
    }[],
    // The owner's default for categories without their own setting.
    reviewDefault: 'private' | 'friends',
  ) {
    const setting = settings.find(
      (item) => item.categoryKey === categoryKey(entry),
    );
    const canRead =
      entry.status === 'done' &&
      shared &&
      (entry.reviewVisibility ?? setting?.reviewVisibility ?? reviewDefault) ===
        'friends';
    return {
      id: entry.id,
      ...workSnapshot(entry),
      customCategoryId: entry.customCategoryId,
      status: entry.status,
      rating: entry.rating,
      month: entry.month,
      date: entry.date,
      dateStart: entry.dateStart,
      plannedDate: entry.plannedDate,
      // Photos are shown with friends' access only.
      ...(shared
        ? {
            photo: entry.photo,
            photos: entry.photos,
            primaryPhotoIndex: entry.primaryPhotoIndex,
          }
        : {}),
      venue: entry.venue,
      theatreGenre: entry.theatreGenre,
      lectureFormat: entry.lectureFormat,
      review: canRead ? entry.review : '',
      reviewHidden: Boolean(entry.review) && !canRead,
      // «С кем» (2026-12-26): people with accounts are shown to those who see the entry with
      // friends' access, in plans and impressions. Names without an account stay private notes.
      ...(shared
        ? {
            companions: readCompanions(entry.companions).filter(
              (person) => person.userId,
            ),
          }
        : {}),
    };
  }

  async entryLink(userId: string, id: string) {
    const entry = await this.prisma.entry.findUnique({
      where: { id },
      include: {
        customCategory: true,
        user: {
          select: {
            id: true,
            plansVisible: true,
            reviewDefault: true,
            categorySettings: true,
            blockedAt: true,
          },
        },
      },
    });
    if (!entry?.user || (entry.user.blockedAt && entry.userId !== userId))
      throw new NotFoundException('Запись недоступна');
    if (entry.userId === userId)
      return { owned: true as const, entryId: entry.id };
    const shared =
      profilesOpen() ||
      (await this.areFriends(this.prisma, userId, entry.user.id));
    const setting = entry.user.categorySettings.find(
      (item) => item.categoryKey === categoryKey(entry),
    );
    const enabled =
      setting?.enabled ??
      (await defaultCategoryEnabled(this.prisma, categoryKey(entry)));
    if (
      !enabled ||
      (entry.status === 'plan' &&
        !(shared && entry.user.plansVisible) &&
        !invitedTo(entry, userId))
    )
      throw new NotFoundException('Запись недоступна');
    return {
      owned: false as const,
      ownerId: entry.user.id,
      entry: {
        ...this.readableEntry(
          entry,
          // The plan's invitee sees it like a friend, even with hidden plans.
          shared || invitedTo(entry, userId),
          entry.user.categorySettings,
          entry.user.reviewDefault,
        ),
        invitation:
          (await this.openInvitationsFrom(entry.user.id, userId, entry.id)).get(
            entry.id,
          ) ?? null,
      },
    };
  }

  private async copyPlan(
    tx: Transaction,
    userId: string,
    sourceUserId: string,
    sourceEntryKey: string,
    snapshot: WorkSnapshot,
    sourceKind: 'collection' | 'recommendation' | null,
    // The source's photos, already checked as visible to the user; null copies none.
    photos: EntryPhotos | null = null,
    // A joint plan: the inviter's date and the inviter in «С кем».
    joint?: { plannedDate: string | null; companions: Companion[] },
  ) {
    const key = workKey(snapshot);
    const existing = await this.findOwned(tx, userId, key);
    if (existing)
      return {
        id: existing.id,
        created: false,
        status: existing.status,
        categoryEnabled: true,
      };
    let customCategoryId: string | null = null;
    if (snapshot.type === 'custom') {
      const name = snapshot.customCategoryName || 'Своя категория';
      const category = await tx.customCategory.upsert({
        where: {
          userId_normalizedName: {
            userId,
            normalizedName: normalizeCategoryName(name),
          },
        },
        create: { userId, name, normalizedName: normalizeCategoryName(name) },
        update: {},
      });
      customCategoryId = category.id;
    }
    const entry = await tx.entry.create({
      data: {
        id: randomUUID(),
        userId,
        type: snapshot.type,
        title: snapshot.title,
        artist: snapshot.artist,
        author: snapshot.author,
        director: snapshot.director,
        genre: snapshot.genre,
        customCategoryId,
        status: 'plan',
        rating: null,
        month: null,
        review: '',
        ...photos,
        ...(joint
          ? {
              plannedDate: joint.plannedDate,
              companions: joint.companions as unknown as Prisma.InputJsonValue,
            }
          : {}),
        socialKey: key,
        ...(sourceKind ? { sourceUserId, sourceEntryKey, sourceKind } : {}),
      },
    });
    const category = await tx.categorySetting.findUnique({
      where: {
        userId_categoryKey: { userId, categoryKey: categoryKey(entry) },
      },
    });
    return {
      id: entry.id,
      created: true,
      status: entry.status,
      categoryEnabled:
        category?.enabled ??
        (await defaultCategoryEnabled(tx, categoryKey(entry))),
    };
  }
  // A friend's entry the user may see: an enabled category, and plans only when shared.
  private async sharedEntry(
    tx: Transaction,
    userId: string,
    ownerId: string,
    entryId: string,
  ) {
    const owner = await this.target(tx, userId, ownerId);
    const user = await tx.user.findUniqueOrThrow({
      where: { id: owner.id },
      select: { plansVisible: true },
    });
    const entry = await tx.entry.findFirst({
      where: { id: entryId, userId: ownerId },
      include: { customCategory: true },
    });
    if (!entry) throw new NotFoundException('Запись не найдена');
    const setting = await tx.categorySetting.findUnique({
      where: {
        userId_categoryKey: {
          userId: ownerId,
          categoryKey: categoryKey(entry),
        },
      },
    });
    if (
      !(
        setting?.enabled ??
        (await defaultCategoryEnabled(tx, categoryKey(entry)))
      ) ||
      (entry.status === 'plan' &&
        !invitedTo(entry, userId) &&
        !(
          user.plansVisible &&
          (profilesOpen() || (await this.areFriends(tx, userId, ownerId)))
        ))
    )
      throw new NotFoundException('Запись не найдена');
    return entry;
  }
  async addPlan(
    userId: string,
    ownerId: string,
    entryId: string,
    body?: unknown,
  ) {
    const withPhotos = wantsPhotos(body);
    return this.transaction(async (tx) => {
      const entry = await this.sharedEntry(tx, userId, ownerId, entryId);
      // Invited to this plan: «В мои планы» from the collection is the same as accepting.
      const invitation = await this.invitationTo(
        tx,
        userId,
        entry,
        'joint_plan',
      );
      if (invitation)
        return this.takeJointPlan(tx, userId, invitation, withPhotos);
      // Photos are visible with friends' access only, as in readableEntry.
      const photos =
        withPhotos &&
        (profilesOpen() || (await this.areFriends(tx, userId, ownerId)))
          ? entryPhotos(entry)
          : null;
      return this.copyPlan(
        tx,
        userId,
        ownerId,
        entry.id,
        workSnapshot(entry),
        'collection',
        photos,
      );
    });
  }
  // «Уже знакомо» from someone's collection: the user's own impression, without a source.
  async addKnown(
    userId: string,
    ownerId: string,
    entryId: string,
    body: unknown,
  ) {
    if (!body || typeof body !== 'object' || !Object.keys(body).length)
      throw new BadRequestException('Заполни своё впечатление');
    const draft = body as Record<string, unknown>;
    // Decode before opening a database transaction; retries must not repeat image work.
    await assertEntryImages(draft);
    return this.transaction(async (tx) => {
      const entry = await this.sharedEntry(tx, userId, ownerId, entryId);
      // Marked in «С кем» of this impression: «Уже знакомо» is the same as accepting.
      const companion = await this.invitationTo(tx, userId, entry, 'companion');
      if (companion) return this.takeImpression(tx, userId, companion, draft);
      const snapshot = workSnapshot(entry);
      const existing = await this.findOwned(tx, userId, workKey(snapshot));
      if (existing?.status === 'done')
        throw new ConflictException(
          'Такая запись уже есть в твоей коллекции. Можно закрыть форму и открыть свою запись.',
        );
      const saved = await this.saveImpression(
        tx,
        userId,
        draft,
        snapshot,
        {},
        existing?.id,
      );
      // A plan taken on advice is now done: its sender sees the result.
      if (existing) await completeAdvice(tx, userId, saved.id);
      // Invited to go together, but it is already known: the invitation is answered too.
      const plan = await this.invitationTo(tx, userId, entry, 'joint_plan');
      if (plan)
        await tx.recommendation.update({
          where: { id: plan.id },
          data: {
            handledAt: new Date(),
            outcome: 'known',
            resultEntryId: saved.id,
          },
        });
      return { id: saved.id, created: !existing };
    });
  }
  // The open invitation from the owner of this entry to the user, if any. Taking the entry
  // from the owner's collection answers it, so it does not stay in «Уведомления» as a duplicate.
  private async invitationTo(
    tx: Transaction,
    userId: string,
    entry: { id: string; userId: string | null; status: string },
    kind: 'companion' | 'joint_plan',
  ) {
    if (
      !entry.userId ||
      entry.status !== (kind === 'joint_plan' ? 'plan' : 'done')
    )
      return null;
    const row = await tx.recommendation.findFirst({
      where: {
        recipientId: userId,
        senderId: entry.userId,
        entryId: entry.id,
        kind,
        handledAt: null,
      },
      select: { id: true },
    });
    return row
      ? this.openInvitation(tx, userId, row.id).catch(() => null)
      : null;
  }
  async recommend(userId: string, body: unknown) {
    if (!body || typeof body !== 'object')
      throw new BadRequestException('Укажи, кому советуешь, и запись');
    const {
      recipientId,
      recipientIds,
      entryId,
      note = '',
    } = body as Record<string, unknown>;
    const ids: unknown[] = Array.isArray(recipientIds)
      ? recipientIds
      : [recipientId];
    if (
      !ids.length ||
      ids.length > 20 ||
      ids.some((id) => typeof id !== 'string') ||
      typeof entryId !== 'string' ||
      typeof note !== 'string' ||
      note.length > 500
    )
      throw new BadRequestException('Некорректная рекомендация');
    const recipients = [...new Set(ids as string[])];
    return this.transaction(async (tx) => {
      for (const recipientId of recipients) {
        await this.target(tx, userId, recipientId);
        if (!(await this.canReach(tx, userId, recipientId)))
          throw new ForbiddenException(
            profilesOpen()
              ? 'Этот человек принимает советы только от друзей'
              : 'Рекомендовать можно только друзьям',
          );
      }
      const entry = await tx.entry.findFirst({
        where: { id: entryId, userId },
        include: { customCategory: true },
      });
      if (!entry) throw new NotFoundException('Запись не найдена');
      const created: { recipientId: string; id: string }[] = [];
      const skipped: {
        recipientId: string;
        reason: 'pending' | 'accepted' | 'done';
      }[] = [];
      for (const recipientId of recipients) {
        const existing = await tx.recommendation.findUnique({
          where: {
            senderId_recipientId_sourceKey: {
              senderId: userId,
              recipientId,
              sourceKey: entryId,
            },
          },
        });
        if (existing && !existing.handledAt) {
          skipped.push({ recipientId, reason: 'pending' });
          continue;
        }
        if (existing?.outcome === 'accepted') {
          skipped.push({ recipientId, reason: 'accepted' });
          continue;
        }
        if (existing?.outcome && positiveOutcomes.includes(existing.outcome)) {
          skipped.push({ recipientId, reason: 'done' });
          continue;
        }
        const data = {
          entryId,
          snapshot: workSnapshot(entry),
          note: note.trim(),
          handledAt: null,
          outcome: null,
          resultEntryId: null,
          senderSeenAt: null,
          createdAt: new Date(),
        };
        // A declined advice may be sent again: the same row becomes a fresh incoming item.
        const row = existing
          ? await tx.recommendation.update({ where: { id: existing.id }, data })
          : await tx.recommendation.create({
              data: {
                ...data,
                senderId: userId,
                recipientId,
                sourceKey: entryId,
              },
            });
        created.push({ recipientId, id: row.id });
      }
      if (!created.length)
        throw new ConflictException(
          skipped.every((item) => item.reason === 'accepted')
            ? 'Этот совет уже в планах у получателя'
            : skipped.some((item) => item.reason === 'pending')
              ? 'Этот совет уже ждёт ответа'
              : 'На этот совет уже ответили',
        );
      return { id: created[0]!.id, sent: created, skipped };
    });
  }
  async recommendations(userId: string) {
    const [links, rows] = await Promise.all([
      this.prisma.friendship.findMany({
        where: { accepted: true, OR: [{ lowId: userId }, { highId: userId }] },
      }),
      this.prisma.recommendation.findMany({
        where: {
          kind: 'recommendation',
          OR: [
            { senderId: userId },
            {
              recipientId: userId,
              handledAt: null,
              sender: { blockedAt: null },
            },
          ],
        },
        include: {
          sender: { select: publicUserSelect },
          recipient: { select: publicUserSelect },
          entry: {
            include: {
              customCategory: true,
              user: { select: { categorySettings: true } },
            },
          },
          resultEntry: { select: ratedEntrySelect },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    const friends = new Set(
      links.map((link) => (link.lowId === userId ? link.highId : link.lowId)),
    );
    const defaults = await loadBuiltInCategories(this.prisma);
    const publicRating = (entry: RatedEntry | null, ownerId: string) =>
      readPublicRating(entry, ownerId, defaults);
    const dto = (row: (typeof rows)[number]) => ({
      id: row.id,
      work: readSnapshot(row.snapshot),
      // Advice from a stranger is listed only while profiles are open, and then photos are open
      // too; otherwise it is between friends, who see photos. The sender's main photo as the cover.
      cover: primaryPhoto(row.entry),
      note: row.note,
      createdAt: row.createdAt,
      person: row.senderId === userId ? row.recipient : row.sender,
    });
    const incoming = rows.filter(
      (row) =>
        row.recipientId === userId &&
        (profilesOpen() || friends.has(row.senderId)),
    );
    const owned = incoming.length
      ? await this.prisma.entry.findMany({
          where: { userId },
          select: ownedWorkSelect,
        })
      : [];
    return {
      incoming: incoming.map((row) => {
        const key = workKey(readSnapshot(row.snapshot));
        return {
          ...dto(row),
          senderEntry: publicRating(row.entry, row.senderId),
          // What the recipient already has: an impression needs no form to answer.
          ownStatus: ownedWork(owned, key)?.status ?? null,
        };
      }),
      sent: rows
        .filter((row) => row.senderId === userId)
        .map((row) => ({
          ...dto(row),
          entryId: row.sourceKey,
          status: row.handledAt ? (row.outcome ?? 'closed') : 'pending',
          handledAt: row.handledAt,
          seen: Boolean(row.senderSeenAt),
          rating:
            publicRating(row.resultEntry, row.recipientId)?.rating ?? null,
        })),
    };
  }
  async notifications(userId: string) {
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const mine = { OR: [{ lowId: userId }, { highId: userId }] };
    const people = {
      low: { select: publicUserSelect },
      high: { select: publicUserSelect },
    };
    const visible = { low: { blockedAt: null }, high: { blockedAt: null } };
    const [requests, accepted, outcomes] = await Promise.all([
      this.prisma.friendship.findMany({
        where: {
          ...mine,
          ...visible,
          accepted: false,
          requestedById: { not: userId },
        },
        include: people,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.friendship.findMany({
        where: {
          ...mine,
          ...visible,
          accepted: true,
          requestedById: userId,
          acceptedAt: { gte: since },
        },
        include: people,
        orderBy: { acceptedAt: 'desc' },
        take: 50,
      }),
      this.prisma.recommendation.findMany({
        where: {
          senderId: userId,
          outcome: { in: positiveOutcomes },
          handledAt: { gte: since },
          recipient: { blockedAt: null },
        },
        include: {
          recipient: { select: publicUserSelect },
          resultEntry: { select: ratedEntrySelect },
        },
        orderBy: { handledAt: 'desc' },
        take: 50,
      }),
    ]);
    const defaults = outcomes.length
      ? await loadBuiltInCategories(this.prisma)
      : [];
    const other = (link: (typeof requests)[number]) =>
      link.lowId === userId ? link.high : link.low;
    return {
      requests: requests.map((link) => ({
        person: other(link),
        createdAt: link.createdAt,
      })),
      events: [
        ...accepted.map((link) => ({
          id: `friend:${other(link).id}`,
          kind: 'friend' as const,
          person: other(link),
          work: null,
          rating: null,
          createdAt: link.acceptedAt!,
          seen: Boolean(link.requesterSeenAt),
        })),
        ...outcomes.map((row) => ({
          id: row.id,
          kind: row.kind,
          person: row.recipient,
          work: readSnapshot(row.snapshot),
          // The friend's own rating of the joint impression, by profile rules.
          rating:
            readPublicRating(row.resultEntry, row.recipientId, defaults)
              ?.rating ?? null,
          createdAt: row.handledAt!,
          seen: Boolean(row.senderSeenAt),
        })),
      ].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
    };
  }
  async markSeen(userId: string, body: unknown) {
    const scope =
      body && typeof body === 'object'
        ? (body as Record<string, unknown>).scope
        : undefined;
    const now = new Date();
    if (scope === 'friends')
      await this.prisma.friendship.updateMany({
        where: {
          OR: [{ lowId: userId }, { highId: userId }],
          accepted: true,
          requestedById: userId,
          requesterSeenAt: null,
        },
        data: { requesterSeenAt: now },
      });
    else if (scope === 'sent' || scope === 'joint')
      await this.prisma.recommendation.updateMany({
        where: {
          senderId: userId,
          kind:
            scope === 'sent'
              ? 'recommendation'
              : { in: ['companion', 'joint_plan'] },
          outcome: { in: positiveOutcomes },
          senderSeenAt: null,
        },
        data: { senderSeenAt: now },
      });
    else throw new BadRequestException('Некорректный раздел уведомлений');
  }
  private async openAdvice(tx: Transaction, userId: string, id: string) {
    const row = await tx.recommendation.findFirst({
      where: { id, recipientId: userId, kind: 'recommendation' },
    });
    if (!row) throw new NotFoundException('Рекомендация не найдена');
    if (row.handledAt)
      throw new ConflictException('Эта рекомендация уже обработана');
    if (!(await this.mayAnswer(tx, userId, row.senderId)))
      throw new ForbiddenException('Вы больше не друзья');
    return row;
  }
  async handleRecommendation(
    userId: string,
    id: string,
    accept: boolean,
    body?: unknown,
  ) {
    const withPhotos = accept && wantsPhotos(body);
    return this.transaction(async (tx) => {
      const row = await this.openAdvice(tx, userId, id);
      // Advice is between friends: the sender's entry, as it is now, if they can still see it.
      const photos =
        withPhotos && row.entryId
          ? await this.sharedEntry(tx, userId, row.senderId, row.entryId).then(
              entryPhotos,
              () => null,
            )
          : null;
      const result = accept
        ? await this.copyPlan(
            tx,
            userId,
            row.senderId,
            row.sourceKey,
            readSnapshot(row.snapshot),
            'recommendation',
            photos,
          )
        : null;
      await tx.recommendation.update({
        where: { id },
        data: {
          handledAt: new Date(),
          // An impression that already exists is not a plan: the sender must not see «В планах».
          outcome: !result
            ? 'declined'
            : result.status === 'done'
              ? 'known'
              : 'accepted',
          resultEntryId: result?.id ?? null,
        },
      });
      return result;
    });
  }
  // «Уже знакомо»: an existing impression answers at once; otherwise the recipient fills in
  // their own one, and a matching plan turns into it.
  async knownRecommendation(userId: string, id: string, body?: unknown) {
    const draft =
      body && typeof body === 'object' && Object.keys(body).length
        ? (body as Record<string, unknown>)
        : undefined;
    // Decode before opening a database transaction; retries must not repeat image work.
    if (draft) await assertEntryImages(draft);
    return this.transaction(async (tx) => {
      const row = await this.openAdvice(tx, userId, id);
      const snapshot = readSnapshot(row.snapshot);
      const existing = await this.findOwned(tx, userId, workKey(snapshot));
      let entryId = existing?.id;
      if (existing?.status !== 'done') {
        if (!draft) throw new BadRequestException('Заполни своё впечатление');
        // Known before the advice, so the new entry is not marked «По совету».
        const saved = await this.saveImpression(
          tx,
          userId,
          draft,
          snapshot,
          {},
          existing?.id,
        );
        entryId = saved.id;
        await completeAdvice(tx, userId, saved.id);
      } else if (draft)
        throw new ConflictException(
          'Такая запись уже есть в твоей коллекции. Можно закрыть форму и открыть свою запись.',
        );
      await tx.recommendation.update({
        where: { id },
        data: {
          handledAt: new Date(),
          outcome: 'known',
          resultEntryId: entryId!,
        },
      });
      return { id: entryId!, created: !existing };
    });
  }
  async companionInvitations(userId: string) {
    const [links, rows] = await Promise.all([
      this.prisma.friendship.findMany({
        where: { accepted: true, OR: [{ lowId: userId }, { highId: userId }] },
      }),
      this.prisma.recommendation.findMany({
        where: {
          recipientId: userId,
          handledAt: null,
          sender: { blockedAt: null },
          // A plan invitation lives while the plan does; a completed plan sends its own.
          OR: [
            { kind: 'companion', entry: { status: 'done' } },
            { kind: 'joint_plan', entry: { status: 'plan' } },
          ],
        },
        include: {
          sender: { select: publicUserSelect },
          entry: {
            select: { photo: true, photos: true, primaryPhotoIndex: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    const friends = new Set(
      links.map((link) => (link.lowId === userId ? link.highId : link.lowId)),
    );
    return rows
      .filter((row) => profilesOpen() || friends.has(row.senderId))
      .map((row) => ({
        id: row.id,
        kind:
          row.kind === 'joint_plan'
            ? ('plan' as const)
            : ('impression' as const),
        person: row.sender,
        work: row.snapshot,
        // From a friend, or from anyone while profiles (and so photos) are open.
        cover: primaryPhoto(row.entry),
        // The inviter's own entry: the invitation opens it like any friend's entry.
        entryId: row.entryId,
        createdAt: row.createdAt,
      }));
  }
  // Saves the recipient's own impression from the prefilled form. A matching plan, when given,
  // becomes this impression instead of leaving a duplicate.
  private async saveImpression(
    tx: Transaction,
    userId: string,
    value: Record<string, unknown>,
    snapshot: WorkSnapshot,
    source: Pick<
      Prisma.EntryUncheckedCreateInput,
      'sourceUserId' | 'sourceEntryKey' | 'sourceKind'
    >,
    planId?: string,
  ) {
    let customCategoryId = value.customCategoryId;
    if (value.type === 'custom' && value.useSourceCategory === true) {
      if (snapshot.type !== 'custom' || !snapshot.customCategoryName)
        throw new BadRequestException('Выбери свою категорию');
      const name = snapshot.customCategoryName;
      const category = await tx.customCategory.upsert({
        where: {
          userId_normalizedName: {
            userId,
            normalizedName: normalizeCategoryName(name),
          },
        },
        create: { userId, name, normalizedName: normalizeCategoryName(name) },
        update: {},
      });
      customCategoryId = category.id;
    }
    const draft = {
      ...value,
      id: planId ?? randomUUID(),
      status: 'done',
      customCategoryId: value.type === 'custom' ? customCategoryId : undefined,
    };
    if (!validateEntry(draft))
      throw new BadRequestException('Проверь поля и выбери свою оценку');
    if (isFutureImpression(draft))
      throw new BadRequestException(futureDateMessage);
    const selectedCategory =
      draft.type === 'custom'
        ? await tx.customCategory.findFirst({
            where: { id: draft.customCategoryId, userId },
          })
        : null;
    if (draft.type === 'custom' && !selectedCategory)
      throw new BadRequestException('Выбери свою категорию');
    const key = workKey({
      ...draft,
      artist: draft.artist ?? null,
      author: draft.author ?? null,
      director: draft.director ?? null,
      customCategoryName: selectedCategory?.name ?? null,
    });
    const existing = await this.findOwned(tx, userId, key);
    if (existing && existing.id !== planId)
      throw new ConflictException(
        'Такая запись уже есть в твоей коллекции. Можно закрыть форму и открыть свою запись.',
      );
    const data = entryCreateData(draft);
    return planId
      ? tx.entry.update({ where: { id: planId, userId }, data })
      : tx.entry.create({
          data: { ...data, userId, socialKey: key, ...source },
        });
  }
  private async findOwned(tx: Transaction, userId: string, key: string) {
    const owned = await tx.entry.findMany({
      where: { userId },
      select: ownedWorkSelect,
    });
    return ownedWork(owned, key);
  }
  // An unanswered invitation whose source is still in the matching state: done for an
  // impression, plan for a joint plan.
  private async openInvitation(tx: Transaction, userId: string, id: string) {
    const row = await tx.recommendation.findFirst({
      where: {
        id,
        recipientId: userId,
        kind: { in: ['companion', 'joint_plan'] },
      },
      include: { entry: { select: { status: true } } },
    });
    const status = row?.kind === 'joint_plan' ? 'plan' : 'done';
    if (!row?.entry || row.entry.status !== status || row.handledAt)
      throw new NotFoundException('Приглашение больше недоступно');
    if (!(await this.mayAnswer(tx, userId, row.senderId)))
      throw new ForbiddenException('Вы больше не друзья');
    return row;
  }
  // «В мои планы» on a joint-plan invitation: the recipient's own plan with the inviter in
  // «С кем» and the inviter's date. A work already in the collection is not duplicated.
  async acceptJointPlan(userId: string, id: string, body?: unknown) {
    const withPhotos = wantsPhotos(body);
    return this.transaction(async (tx) => {
      const row = await this.openInvitation(tx, userId, id);
      if (row.kind !== 'joint_plan')
        throw new BadRequestException('Это приглашение добавить впечатление');
      return this.takeJointPlan(tx, userId, row, withPhotos);
    });
  }
  private async takeJointPlan(
    tx: Transaction,
    userId: string,
    row: Awaited<ReturnType<SocialService['openInvitation']>>,
    withPhotos: boolean,
  ) {
    const id = row.id;
    const sender = await tx.user.findUniqueOrThrow({
      where: { id: row.senderId },
      select: publicUserSelect,
    });
    const inviter: Companion = {
      userId: sender.id,
      name: personName(sender),
    };
    const snapshot = readSnapshot(row.snapshot) as WorkSnapshot & {
      plannedDate?: string | null;
    };
    const photos =
      withPhotos && row.entryId
        ? await this.sharedEntry(tx, userId, row.senderId, row.entryId).then(
            entryPhotos,
            () => null,
          )
        : null;
    const result = await this.copyPlan(
      tx,
      userId,
      row.senderId,
      row.sourceKey,
      snapshot,
      null,
      photos,
      { plannedDate: snapshot.plannedDate ?? null, companions: [inviter] },
    );
    // An existing plan of the same work gets the inviter in «С кем».
    if (!result.created && result.status === 'plan') {
      const own = await tx.entry.findUniqueOrThrow({
        where: { id: result.id },
        select: { companions: true },
      });
      const companions = readCompanions(own.companions);
      if (!companions.some((person) => person.userId === inviter.userId))
        await tx.entry.update({
          where: { id: result.id },
          data: {
            companions: [
              ...companions,
              inviter,
            ] as unknown as Prisma.InputJsonValue,
          },
        });
    }
    await tx.recommendation.update({
      where: { id },
      data: {
        handledAt: new Date(),
        outcome: result.status === 'done' ? 'known' : 'accepted',
        resultEntryId: result.id,
      },
    });
    return result;
  }
  async handleCompanionInvitation(userId: string, id: string, body?: unknown) {
    // Decode before opening a database transaction; retries must not repeat image work.
    if (body !== undefined) await assertEntryImages(body);
    return this.transaction(async (tx) => {
      const row = await this.openInvitation(tx, userId, id);
      if (body === undefined) {
        await tx.recommendation.update({
          where: { id },
          data: { handledAt: new Date(), outcome: 'declined' },
        });
        return { dismissed: true };
      }
      if (row.kind === 'joint_plan')
        throw new BadRequestException('Это приглашение в план');
      if (!body || typeof body !== 'object' || Array.isArray(body))
        throw new BadRequestException('Заполни своё впечатление');
      return this.takeImpression(
        tx,
        userId,
        row,
        body as Record<string, unknown>,
      );
    });
  }
  // The recipient's own impression from a «С кем» invitation; closes the invitation.
  private async takeImpression(
    tx: Transaction,
    userId: string,
    row: Awaited<ReturnType<SocialService['openInvitation']>>,
    body: Record<string, unknown>,
  ) {
    const id = row.id;
    const snapshot = readSnapshot(row.snapshot);
    // A joint plan taken earlier becomes this impression instead of a conflict.
    const existing = await this.findOwned(tx, userId, workKey(snapshot));
    const saved = await this.saveImpression(
      tx,
      userId,
      body,
      snapshot,
      {
        sourceUserId: row.senderId,
        sourceEntryKey: row.entryId,
        sourceKind: 'companion',
      },
      existing?.status === 'plan' ? existing.id : undefined,
    );
    if (existing?.status === 'plan') await completeAdvice(tx, userId, saved.id);
    await tx.recommendation.update({
      where: { id },
      // The joint impression: its rating is shown to the sender in the answer.
      data: {
        handledAt: new Date(),
        outcome: 'accepted',
        resultEntryId: saved.id,
      },
    });
    return { id: saved.id, created: true };
  }
  async companions(userId: string, entryId: string, body: unknown) {
    if (!body || typeof body !== 'object')
      throw new BadRequestException('Укажи имена');
    const items = (body as Record<string, unknown>).companions;
    if (!Array.isArray(items) || items.length > 20)
      throw new BadRequestException('Можно отметить до 20 человек');
    return this.transaction(async (tx) => {
      const source = await tx.entry.findFirst({
        where: { id: entryId, userId },
        include: { customCategory: true },
      });
      if (!source) throw new NotFoundException('Запись не найдена');
      const companions: { userId: string | null; name: string }[] = [];
      const keys = new Set<string>();
      for (const item of items as unknown[]) {
        if (!item || typeof item !== 'object')
          throw new BadRequestException('Некорректная пометка');
        const value = item as Record<string, unknown>;
        let name: string;
        let personId: string | null = null;
        if (typeof value.userId === 'string') {
          const person = await this.target(tx, userId, value.userId);
          personId = person.id;
          name = personName(person);
        } else if (
          (value.userId === null || value.userId === undefined) &&
          typeof value.name === 'string' &&
          value.name.trim() &&
          value.name.trim().length <= 80
        )
          name = value.name.trim();
        else
          throw new BadRequestException(
            'Имя должно содержать от 1 до 80 символов',
          );
        const key = personId ?? normalize(name);
        if (!keys.has(key)) {
          keys.add(key);
          companions.push({ userId: personId, name });
        }
      }
      await tx.entry.update({
        where: { id: entryId, userId },
        data: { companions },
      });
      const recipients = companions.flatMap((person) =>
        person.userId ? [person.userId] : [],
      );
      await tx.recommendation.updateMany({
        where: {
          senderId: userId,
          entryId,
          kind: { in: ['companion', 'joint_plan'] },
          handledAt: null,
          recipientId: { notIn: recipients },
        },
        data: { handledAt: new Date(), outcome: 'cancelled' },
      });
      let invitationsSent = 0;
      // A plan invites to go together (2026-12-26); a done entry, to add the joint impression.
      const plan = source.status === 'plan';
      const kind = plan ? ('joint_plan' as const) : ('companion' as const);
      const snapshot = plan
        ? { ...companionSnapshot(source), plannedDate: source.plannedDate }
        : companionSnapshot(source);
      for (const recipientId of recipients) {
        if (!(await this.canReach(tx, userId, recipientId))) continue;
        const sourceKey = `${plan ? 'joint-plan' : 'companion'}:${entryId}`;
        const existing = await tx.recommendation.findUnique({
          where: {
            senderId_recipientId_sourceKey: {
              senderId: userId,
              recipientId,
              sourceKey,
            },
          },
        });
        if (existing) continue;
        await tx.recommendation.create({
          data: {
            kind,
            senderId: userId,
            recipientId,
            entryId,
            sourceKey,
            snapshot,
          },
        });
        invitationsSent++;
      }
      return { companions, invitationsSent };
    });
  }
}
