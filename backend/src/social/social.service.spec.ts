import { categoryFixture } from '../../test/category-fixture.js';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service.js';
import { SocialService } from './social.service.js';
import {
  companionSnapshot,
  readCompanions,
  workKey,
  workSnapshot,
} from './social-data.js';

function fixture(friend = false) {
  const user = {
    id: 'owner',
    handle: 'owner',
    firstName: 'Маша',
    lastName: 'Орлова',
    avatar: null,
    plansVisible: true,
    categorySettings: [
      { categoryKey: 'book', enabled: true, reviewVisibility: 'friends' },
    ],
  };
  const entries = [
    {
      id: 'one',
      userId: 'owner',
      type: 'book',
      title: 'Книга',
      status: 'done',
      rating: 9,
      review: 'Друзьям',
      reviewVisibility: null,
      month: '2026-11',
      date: '2026-11-01',
      customCategoryId: null,
      companions: [{ name: 'Личная пометка' }],
      photos: ['PRIVATE_PHOTO'],
    },
    {
      id: 'two',
      userId: 'owner',
      type: 'book',
      title: 'Другая книга',
      status: 'done',
      rating: 8,
      review: 'Только мне',
      reviewVisibility: 'private',
      month: '2026-11',
      date: '2026-11-02',
      customCategoryId: null,
    },
  ];
  const db = {
    builtInCategory: categoryFixture(),
    user: {
      findUnique: vi.fn().mockResolvedValue(user),
      findFirst: vi.fn().mockResolvedValue(user),
    },
    friendship: {
      findUnique: vi.fn().mockResolvedValue(friend ? { accepted: true } : null),
    },
    follow: { findUnique: vi.fn().mockResolvedValue({ followerId: 'viewer' }) },
    recommendation: {
      findMany: vi.fn().mockResolvedValue([]),
      findFirst: vi.fn().mockResolvedValue(null),
      update: vi.fn(),
    },
    entry: {
      findMany: vi.fn().mockResolvedValue(entries),
      findUnique: vi.fn().mockResolvedValue(null),
      findFirst: vi.fn().mockResolvedValue(null),
      update: vi.fn(),
    },
    $transaction: vi.fn(),
  };
  db.$transaction.mockImplementation(
    async (action: (tx: unknown) => Promise<unknown>) => action(db),
  );
  return { db, service: new SocialService(db as unknown as PrismaService) };
}
// Friends-only access (OPEN_PROFILES=false); the demo mode with open profiles is tested below.
describe('Social privacy boundaries', () => {
  beforeEach(() => vi.stubEnv('OPEN_PROFILES', 'false'));
  afterEach(() => vi.unstubAllEnvs());
  it('opens an owned link without exposing an owner response through public projection', async () => {
    const { service, db } = fixture();
    const user = await db.user.findUnique();
    const [entry] = await db.entry.findMany();
    db.entry.findUnique.mockResolvedValue({ ...entry, user } as never);
    expect(await service.entryLink('owner', 'one')).toEqual({
      owned: true,
      entryId: 'one',
    });
  });

  it.each([false, true])(
    'applies existing review permissions to a direct link (friend=%s)',
    async (friend) => {
      const { service, db } = fixture(friend);
      const user = await db.user.findUnique();
      const [entry] = await db.entry.findMany();
      db.entry.findUnique.mockResolvedValue({ ...entry, user } as never);
      const result = await service.entryLink('viewer', 'one');
      expect(result.owned).toBe(false);
      if (result.owned) throw new Error('Unexpected owned entry');
      expect(result.entry.review).toBe(friend ? 'Друзьям' : '');
      expect(result.entry.reviewHidden).toBe(!friend);
      // Photos only for friends, like friends-only reviews.
      if (friend) expect(result.entry.photos).toEqual(['PRIVATE_PHOTO']);
      else expect(result.entry).not.toHaveProperty('photos');
      // Only people with accounts; the fixture's name without an account stays private.
      if (friend) expect(result.entry.companions).toEqual([]);
      else expect(result.entry).not.toHaveProperty('companions');
      expect(result.entry).not.toHaveProperty('user');
    },
  );

  it('keeps an explicitly private review hidden from friends via links', async () => {
    const { service, db } = fixture(true);
    const user = await db.user.findUnique();
    const [, entry] = await db.entry.findMany();
    db.entry.findUnique.mockResolvedValue({ ...entry, user } as never);
    const result = await service.entryLink('viewer', 'two');
    expect(result).toMatchObject({
      owned: false,
      entry: { review: '', reviewHidden: true },
    });
  });

  it('reveals a shared plan to friends but never its private note', async () => {
    const { service, db } = fixture(true);
    const user = await db.user.findUnique();
    const [entry] = await db.entry.findMany();
    db.entry.findUnique.mockResolvedValue({
      ...entry,
      status: 'plan',
      user,
    } as never);
    expect(await service.entryLink('viewer', 'one')).toMatchObject({
      owned: false,
      entry: { status: 'plan', review: '', reviewHidden: true },
    });
  });

  it.each(['plan', 'done'])(
    'shows people with accounts from «С кем» (%s), but not private names',
    async (status) => {
      const { service, db } = fixture(true);
      const user = await db.user.findUnique();
      const [entry] = await db.entry.findMany();
      db.entry.findUnique.mockResolvedValue({
        ...entry,
        status,
        companions: [
          { userId: 'viewer', name: 'Я' },
          { userId: null, name: 'Мама' },
        ],
        user,
      } as never);
      expect(await service.entryLink('viewer', 'one')).toMatchObject({
        entry: { companions: [{ userId: 'viewer', name: 'Я' }] },
      });
    },
  );

  it('opens a hidden plan to the person invited in its «С кем»', async () => {
    const { service, db } = fixture(false);
    const user = await db.user.findUnique();
    const [entry] = await db.entry.findMany();
    db.entry.findUnique.mockResolvedValue({
      ...entry,
      status: 'plan',
      companions: [{ userId: 'viewer', name: 'Я' }],
      user: { ...user, plansVisible: false },
    } as never);
    expect(await service.entryLink('viewer', 'one')).toMatchObject({
      owned: false,
      entry: { status: 'plan' },
    });
  });

  it.each(['missing', 'hidden-category', 'stranger-plan', 'private-plan'])(
    'returns the same unavailable response for %s',
    async (scenario) => {
      const { service, db } = fixture(scenario === 'private-plan');
      const user = await db.user.findUnique();
      const [entry] = await db.entry.findMany();
      if (scenario !== 'missing')
        db.entry.findUnique.mockResolvedValue({
          ...entry,
          status: scenario.includes('plan') ? 'plan' : 'done',
          user: {
            ...user,
            plansVisible: scenario !== 'private-plan',
            categorySettings: [
              {
                categoryKey: 'book',
                enabled: scenario !== 'hidden-category',
                reviewVisibility: 'friends',
              },
            ],
          },
        } as never);
      await expect(service.entryLink('viewer', 'one')).rejects.toThrow(
        'Запись недоступна',
      );
    },
  );

  it('a subscription never reveals friends-only reviews, plans, private names or photos', async () => {
    const { service, db } = fixture();
    const result = await service.profile('viewer', 'owner');
    expect(result.person.following).toBe(true);
    expect(result.canViewPlans).toBe(false);
    expect(db.entry.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'owner', status: 'done' } }),
    );
    expect(result.entries.map((entry) => entry.review)).toEqual(['', '']);
    expect(result.entries.map((entry) => entry.rating)).toEqual([9, 8]);
    expect(JSON.stringify(result)).not.toContain('Личная пометка');
    expect(JSON.stringify(result)).not.toContain('PRIVATE_PHOTO');
    expect(result.person).not.toHaveProperty('email');
  });
  it('friendship enables category reviews but preserves a private entry exception', async () => {
    const { service } = fixture(true);
    const result = await service.profile('viewer', 'owner');
    expect(result.canViewPlans).toBe(true);
    expect(result.entries[0]?.review).toBe('Друзьям');
    expect(result.entries[1]?.review).toBe('');
    expect(result.entries[1]?.reviewHidden).toBe(true);
  });
  it('only confirmed friends may send recommendations', async () => {
    const { service, db } = fixture();
    await expect(
      service.recommend('viewer', {
        recipientId: 'owner',
        entryId: 'one',
        note: '',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(db.entry.findFirst).not.toHaveBeenCalled();
  });
  it('companions cannot be attached to an entry owned by someone else', async () => {
    const { service, db } = fixture();
    await expect(
      service.companions('viewer', 'foreign-entry', {
        companions: [{ userId: null, name: 'Мама' }],
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(db.entry.update).not.toHaveBeenCalled();
  });
});
// «В мои планы» copies the photos of an entry the user may see, unless «Взять фото» is off.
const source = () => ({
  id: 'one',
  userId: 'owner',
  type: 'book',
  title: 'Книга',
  author: 'Автор',
  status: 'done',
  customCategoryId: null,
  customCategory: null,
  photo: null,
  photos: ['PRIVATE_PHOTO', 'SECOND'],
  primaryPhotoIndex: 1,
});
function planFixture(friend: boolean) {
  const { db, service } = fixture(friend);
  const extra = db as unknown as Record<string, unknown>;
  db.entry.findFirst.mockResolvedValue(source());
  db.entry.findMany.mockResolvedValue([]);
  extra.user = {
    ...db.user,
    findUniqueOrThrow: vi.fn().mockResolvedValue({ plansVisible: true }),
  };
  const create = vi.fn(async ({ data }: { data: object }) => data);
  extra.entry = { ...db.entry, create };
  extra.categorySetting = { findUnique: vi.fn().mockResolvedValue(null) };
  extra.recommendation = {
    findFirst: vi.fn().mockResolvedValue({
      id: 'advice',
      senderId: 'owner',
      recipientId: 'viewer',
      entryId: 'one',
      sourceKey: 'one',
      snapshot: { type: 'book', title: 'Книга', author: 'Автор' },
      handledAt: null,
    }),
    update: vi.fn(),
  };
  return { db, create, service };
}
describe('Photos copied to plans', () => {
  afterEach(() => vi.unstubAllEnvs());
  it('a friend takes photos by default and may decline them', async () => {
    vi.stubEnv('OPEN_PROFILES', 'false');
    const { create, service } = planFixture(true);
    await service.addPlan('viewer', 'owner', 'one');
    expect(create.mock.calls[0]![0].data).toMatchObject({
      status: 'plan',
      photos: ['PRIVATE_PHOTO', 'SECOND'],
      primaryPhotoIndex: 1,
    });
    await service.addPlan('viewer', 'owner', 'one', { withPhotos: false });
    expect(create.mock.calls[1]![0].data).not.toHaveProperty('photos');
  });
  it('a stranger never copies photos they cannot see', async () => {
    vi.stubEnv('OPEN_PROFILES', 'false');
    const { create, service } = planFixture(false);
    await service.addPlan('viewer', 'owner', 'one', { withPhotos: true });
    expect(create.mock.calls[0]![0].data).not.toHaveProperty('photos');
  });
  it("accepted advice brings the sender's current photos, or none once the entry is gone", async () => {
    vi.stubEnv('OPEN_PROFILES', 'false');
    const { create, service } = planFixture(true);
    await service.handleRecommendation('viewer', 'advice', true);
    expect(create.mock.calls[0]![0].data).toMatchObject({
      photos: ['PRIVATE_PHOTO', 'SECOND'],
      sourceKind: 'recommendation',
    });
    const gone = planFixture(true);
    const db = gone.service['prisma'] as unknown as {
      entry: { findFirst: ReturnType<typeof vi.fn> };
    };
    db.entry.findFirst.mockResolvedValue(null);
    await gone.service.handleRecommendation('viewer', 'advice', true);
    expect(gone.create).toHaveBeenCalledOnce();
    expect(gone.create.mock.calls[0]![0].data).not.toHaveProperty('photos');
  });
});
// Invited to an entry, then took it from the inviter's collection: the invitation is answered,
// not left in «Уведомления» as a duplicate (2026-12-28).
function invitedFixture(kind: 'joint_plan' | 'companion') {
  const { db, create, service } = planFixture(true);
  const status = kind === 'joint_plan' ? 'plan' : 'done';
  db.entry.findFirst.mockResolvedValue({ ...source(), status });
  const invitation = {
    id: 'invite',
    kind,
    senderId: 'owner',
    recipientId: 'viewer',
    entryId: 'one',
    sourceKey: `${kind === 'joint_plan' ? 'joint-plan' : 'companion'}:one`,
    snapshot: {
      type: 'book',
      title: 'Книга',
      author: 'Автор',
      plannedDate: '2027-01-10',
    },
    handledAt: null,
    entry: { status },
  };
  const recommendation = db.recommendation as unknown as {
    findFirst: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };
  recommendation.findFirst.mockResolvedValue(invitation);
  (
    db.user as unknown as { findUniqueOrThrow: ReturnType<typeof vi.fn> }
  ).findUniqueOrThrow.mockResolvedValue({
    id: 'owner',
    firstName: 'Яна',
    lastName: 'Р',
    handle: 'yana',
    avatar: null,
    plansVisible: true,
  });
  return { create, service, update: recommendation.update };
}
describe('Taking an invited entry from the collection', () => {
  beforeEach(() => vi.stubEnv('OPEN_PROFILES', 'false'));
  afterEach(() => vi.unstubAllEnvs());
  it('«В мои планы» on a joint plan accepts the invitation', async () => {
    const { create, service, update } = invitedFixture('joint_plan');
    await service.addPlan('viewer', 'owner', 'one');
    expect(create.mock.calls[0]![0].data).toMatchObject({
      status: 'plan',
      plannedDate: '2027-01-10',
      companions: [{ userId: 'owner' }],
    });
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'invite' },
        data: expect.objectContaining({ outcome: 'accepted' }),
      }),
    );
  });
  it('«Уже знакомо» on a «С кем» mark accepts it as the joint impression', async () => {
    const { create, service, update } = invitedFixture('companion');
    await service.addKnown('viewer', 'owner', 'one', {
      type: 'book',
      title: 'Книга',
      author: 'Автор',
      status: 'done',
      rating: 8,
      review: '',
      photos: [],
      month: '2026-11',
      date: '2026-11-01',
      reviewVisibility: 'inherit',
    });
    expect(create.mock.calls[0]![0].data).toMatchObject({
      sourceKind: 'companion',
      sourceUserId: 'owner',
    });
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'invite' },
        data: expect.objectContaining({ outcome: 'accepted' }),
      }),
    );
  });
  it('the collection marks the entries the viewer is invited to', async () => {
    const { service, db } = fixture(true);
    db.recommendation.findMany.mockResolvedValue([
      { id: 'invite', kind: 'companion', entryId: 'one' },
    ]);
    const result = await service.profile('viewer', 'owner');
    expect(result.entries[0]!.invitation).toEqual({
      id: 'invite',
      kind: 'impression',
    });
    expect(result.entries[1]!.invitation).toBeNull();
  });
});
describe('Open profiles (demo)', () => {
  it('advice goes to a searchable stranger, not to one hidden from search', async () => {
    const { service, db } = fixture();
    db.user.findFirst.mockImplementation(
      async ({ where }: { where: { searchable?: boolean } }) =>
        where.searchable ? null : { id: 'owner' },
    );
    await expect(
      service.recommend('viewer', { recipientId: 'owner', entryId: 'one' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    db.user.findFirst.mockResolvedValue({ id: 'owner' });
    // Allowed now: it gets as far as looking up the sender's own entry.
    await expect(
      service.recommend('viewer', { recipientId: 'owner', entryId: 'one' }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(db.entry.findFirst).toHaveBeenCalled();
  });
  it('a stranger sees what friends see, but not a private review or hidden plans', async () => {
    const { service, db } = fixture();
    const result = await service.profile('viewer', 'owner');
    expect(result.person.friend).toBe(false);
    expect(result.canViewPlans).toBe(true);
    expect(result.entries.map((entry) => entry.review)).toEqual([
      'Друзьям',
      '',
    ]);
    expect(result.entries[1]!.reviewHidden).toBe(true);
    expect(result.entries[0]!.photos).toEqual(['PRIVATE_PHOTO']);
    expect(JSON.stringify(result)).not.toContain('Личная пометка');
    expect(JSON.stringify(result)).not.toContain('Только мне');

    const user = await db.user.findUnique();
    db.user.findFirst.mockResolvedValue({ ...user, plansVisible: false });
    const hidden = await service.profile('viewer', 'owner');
    expect(hidden.canViewPlans).toBe(false);
    expect(db.entry.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'owner', status: 'done' } }),
    );
  });
});
describe('Safe recommendation metadata', () => {
  it('snapshots contain only bibliographic data, including when a plan has a private note', () => {
    const entry = {
      type: 'book',
      title: 'Книга',
      author: 'Автор',
      artist: null,
      director: null,
      genre: null,
      review: 'PRIVATE_REVIEW',
      date: '2026-11-01',
      plannedDate: '2026-12-01',
      companions: [{ name: 'PRIVATE_NAME' }],
      photos: ['PRIVATE_PHOTO'],
    };
    const snapshot = workSnapshot(entry as Parameters<typeof workSnapshot>[0]);
    expect(snapshot.title).toBe('Книга');
    for (const key of ['review', 'date', 'plannedDate', 'companions', 'photos'])
      expect(snapshot).not.toHaveProperty(key);
  });
  it('shares joint dates and place without personal content or other companions', () => {
    const shared = companionSnapshot({
      type: 'film',
      title: 'Вместе',
      date: '2026-12-01',
      month: '2026-12',
      venue: 'Кино',
      rating: 10,
      review: 'PRIVATE',
      photos: ['PRIVATE'],
      companions: [{ name: 'PRIVATE' }],
    } as never);
    expect(shared).toMatchObject({
      title: 'Вместе',
      date: '2026-12-01',
      month: '2026-12',
      venue: 'Кино',
    });
    for (const key of [
      'rating',
      'review',
      'photos',
      'photo',
      'companions',
      'reviewVisibility',
    ])
      expect(shared).not.toHaveProperty(key);
  });
  it('deduplicates the same work across people but distinguishes its creator', () => {
    const book = {
      type: 'book',
      title: ' КНИГА ',
      author: 'Автор',
      artist: null,
      director: null,
    } as const;
    expect(workKey(book)).toBe(
      workKey({ ...book, title: 'книга', author: 'автор' }),
    );
    expect(workKey(book)).not.toBe(
      workKey({ ...book, author: 'Другой автор' }),
    );
  });
  it('ignores malformed legacy companion data', () => {
    expect(readCompanions(null)).toEqual([]);
    expect(
      readCompanions([{ userId: null, name: 'Мама' }, { name: 3 }, 'broken']),
    ).toEqual([{ userId: null, name: 'Мама' }]);
  });
});
