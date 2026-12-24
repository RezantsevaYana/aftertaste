// Local backend only. Synthetic users and all their rows are removed in finally.
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
const db = new PrismaClient();
const ids = Array.from({ length: 3 }, () => randomUUID());
const tokens = ids.map(() => randomBytes(32).toString('hex'));
const base = process.env.COMPANION_TEST_URL || 'http://127.0.0.1:3000';
async function request(user, path, method = 'GET', body) {
  const response = await fetch(`${base}/api${path}`, {
    method,
    headers: {
      'X-Aftertaste-Request': '1',
      'Content-Type': 'application/json',
      ...(user === null
        ? {}
        : { Cookie: `aftertaste_session=${tokens[user]}` }),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}
// A real 1×1 PNG: uploaded images are decoded and validated by the server.
const OWN_PHOTO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const tag = (entry, people) =>
  request(0, `/social/entries/${entry.id}/companions`, 'PUT', {
    companions: people.map((i) => ({ userId: ids[i] })),
  });
const inbox = async () =>
  (await request(1, '/social/companion-invitations')).body;
const makeEntry = (title, overrides = {}) =>
  db.entry.create({
    data: {
      id: randomUUID(),
      userId: ids[0],
      type: 'film',
      title,
      director: 'Режиссёр',
      genre: 'Драма',
      status: 'done',
      rating: 10,
      review: 'SENDER_PRIVATE_REVIEW',
      photos: ['SENDER_PRIVATE_PHOTO'],
      month: '2026-12',
      date: '2026-12-01',
      ...overrides,
    },
  });
const draft = (work) => ({
  type: work.type,
  title: work.title,
  director: work.director ?? undefined,
  genre: work.genre ?? undefined,
  rating: 7,
  review: 'Мой отзыв',
  photos: [OWN_PHOTO],
  month: work.month,
  date: work.date ?? undefined,
});
try {
  await db.user.createMany({
    data: ids.map((id) => ({
      id,
      handle: `qa-${id}`,
      email: `${id}@companion.test`,
      firstName: 'Тест',
      passwordHash: 'unusable',
      // The third account is no friend and hidden from search: no invitation even in the open demo mode.
      searchable: id !== ids[2],
    })),
  });
  await db.session.createMany({
    data: ids.map((userId, i) => ({
      userId,
      tokenHash: createHash('sha256').update(tokens[i]).digest('hex'),
      expiresAt: new Date(Date.now() + 600000),
    })),
  });
  const [lowId, highId] = [ids[0], ids[1]].sort((a, b) => (a < b ? -1 : 1));
  await db.friendship.create({
    data: { lowId, highId, requestedById: ids[0], accepted: true },
  });
  const source = await makeEntry('Совместный фильм');
  assert.equal(
    (await request(null, '/social/companion-invitations')).status,
    401,
  );
  assert.equal(
    (
      await request(1, `/social/entries/${source.id}/companions`, 'PUT', {
        companions: [],
      })
    ).status,
    404,
  );
  const tagged = await tag(source, [1, 2]);
  assert.equal(tagged.status, 200);
  assert.equal(tagged.body.invitationsSent, 1);
  assert.equal((await tag(source, [1, 2])).body.invitationsSent, 0);
  const [invitation] = await inbox();
  assert.ok(invitation);
  assert.equal(invitation.work.title, source.title);
  // The invitation opens the inviter's entry: the id leads to a readable friend entry.
  assert.equal(invitation.entryId, source.id);
  const linked = await request(1, `/social/entries/${source.id}`);
  assert.equal(linked.status, 200);
  assert.equal(linked.body.entry.title, source.title);
  assert.equal(invitation.work.date, source.date);
  for (const field of ['rating', 'review', 'photos', 'photo', 'companions'])
    assert.ok(!(field in invitation.work), field);
  // The cover is the sender's main photo: friends (and everyone in the open demo mode) see photos.
  // Nothing else private travels with the invitation.
  assert.equal(invitation.cover, 'SENDER_PRIVATE_PHOTO');
  const { cover: _cover, ...rest } = invitation;
  assert.ok(!JSON.stringify(rest).includes('SENDER_PRIVATE'));
  assert.equal(
    (await request(2, '/social/companion-invitations')).body.length,
    0,
  );
  assert.equal(
    (await request(1, '/social/recommendations')).body.incoming.length,
    0,
  );
  assert.equal(
    (
      await request(
        1,
        `/social/recommendations/${invitation.id}/accept`,
        'POST',
        {},
      )
    ).status,
    404,
  );
  assert.equal(
    await db.entry.count({ where: { userId: ids[1] } }),
    0,
    'No auto-save on receiving/opening',
  );
  assert.equal(
    (
      await request(
        2,
        `/social/companion-invitations/${invitation.id}/accept`,
        'POST',
        draft(invitation.work),
      )
    ).status,
    404,
  );
  assert.equal(
    (
      await request(
        1,
        `/social/companion-invitations/${invitation.id}/accept`,
        'POST',
        { ...draft(invitation.work), rating: null },
      )
    ).status,
    400,
  );
  assert.equal(await db.entry.count({ where: { userId: ids[1] } }), 0);
  const accepted = await request(
    1,
    `/social/companion-invitations/${invitation.id}/accept`,
    'POST',
    draft(invitation.work),
  );
  assert.equal(accepted.status, 201, JSON.stringify(accepted));
  const saved = await db.entry.findUniqueOrThrow({
    where: { id: accepted.body.id },
  });
  assert.equal(saved.userId, ids[1]);
  assert.equal(saved.rating, 7);
  assert.equal(saved.review, 'Мой отзыв');
  assert.deepEqual(saved.photos, [OWN_PHOTO]);
  assert.deepEqual(saved.companions, []);
  assert.equal(saved.sourceKind, 'companion');
  assert.equal(saved.sourceUserId, ids[0]);
  assert.equal((await inbox()).length, 0);
  // The sender's answer shows the friend's own rating of the joint impression.
  const answer = (await request(0, '/social/notifications')).body.events.find(
    (event) => event.id === invitation.id,
  );
  assert.equal(answer?.kind, 'companion');
  assert.equal(answer.rating, 7);
  assert.equal(
    (
      await request(
        1,
        `/social/companion-invitations/${invitation.id}/accept`,
        'POST',
        draft(invitation.work),
      )
    ).status,
    404,
  );
  const normal = await request(0, '/social/recommendations', 'POST', {
    recipientId: ids[1],
    entryId: source.id,
  });
  assert.equal(normal.status, 201);
  assert.equal(
    (await request(1, '/social/recommendations')).body.incoming.length,
    1,
  );
  const normalAccepted = await request(
    1,
    `/social/recommendations/${normal.body.id}/accept`,
    'POST',
    {},
  );
  assert.equal(normalAccepted.status, 201);
  assert.equal(normalAccepted.body.created, false);
  assert.equal(normalAccepted.body.id, saved.id);
  const removed = await makeEntry('Отменённая отметка');
  await tag(removed, [1]);
  await tag(removed, []);
  assert.equal((await inbox()).length, 0);
  await tag(removed, [1]);
  assert.equal((await inbox()).length, 0, 'Removing/readding does not spam');
  const ignored = await makeEntry('Не хочу добавлять');
  await tag(ignored, [1]);
  const ignoredRow = (await inbox())[0];
  assert.equal(
    (
      await request(
        1,
        `/social/companion-invitations/${ignoredRow.id}`,
        'DELETE',
      )
    ).status,
    204,
  );
  const deleted = await makeEntry('Удалённая запись');
  await tag(deleted, [1]);
  const deletedRow = (await inbox())[0];
  await db.entry.delete({ where: { id: deleted.id } });
  assert.equal((await inbox()).length, 0);
  assert.equal(
    (
      await request(
        1,
        `/social/companion-invitations/${deletedRow.id}/accept`,
        'POST',
        draft(deletedRow.work),
      )
    ).status,
    404,
  );
  const planned = await makeEntry('План', {
    status: 'plan',
    rating: null,
    month: null,
    date: null,
  });
  assert.equal((await tag(planned, [1])).body.invitationsSent, 0);
  const category = await db.customCategory.create({
    data: { userId: ids[0], name: 'Прогулки', normalizedName: 'прогулки' },
  });
  const custom = await makeEntry('Совместная прогулка', {
    type: 'custom',
    customCategoryId: category.id,
    director: null,
    genre: null,
  });
  await tag(custom, [1]);
  const customRow = (await inbox())[0];
  assert.equal(await db.customCategory.count({ where: { userId: ids[1] } }), 0);
  const customDraft = {
    type: 'custom',
    title: custom.title,
    customCategoryId: randomUUID(),
    useSourceCategory: true,
    rating: 6,
    review: '',
    month: '2026-12',
    date: '2026-12-01',
  };
  assert.equal(
    (
      await request(
        1,
        `/social/companion-invitations/${customRow.id}/accept`,
        'POST',
        { ...customDraft, rating: null },
      )
    ).status,
    400,
  );
  assert.equal(
    await db.customCategory.count({ where: { userId: ids[1] } }),
    0,
    'Category creation rolls back on invalid draft',
  );
  assert.equal(
    (
      await request(
        1,
        `/social/companion-invitations/${customRow.id}/accept`,
        'POST',
        customDraft,
      )
    ).status,
    201,
  );
  assert.equal(
    await db.customCategory.count({
      where: { userId: ids[1], name: 'Прогулки' },
    }),
    1,
  );
  const duplicate = await makeEntry(source.title);
  await tag(duplicate, [1]);
  const duplicateRow = (await inbox())[0];
  assert.equal(
    (
      await request(
        1,
        `/social/companion-invitations/${duplicateRow.id}/accept`,
        'POST',
        draft(duplicateRow.work),
      )
    ).status,
    409,
  );
  await request(0, `/social/friends/${ids[1]}`, 'DELETE');
  assert.equal((await inbox()).length, 0);
  assert.equal(
    (
      await request(
        1,
        `/social/companion-invitations/${duplicateRow.id}/accept`,
        'POST',
        draft(duplicateRow.work),
      )
    ).status,
    404,
  );
  console.log(
    'PASS companion invitations: friends-only, done-only, safe metadata, no auto-save, manual rating, private/foreign isolation, deduplication, independent review/photos, dismissal/revocation/deleted source, separate recommendations, atomic custom categories, duplicate work protection',
  );
} finally {
  await db.entry.deleteMany({ where: { userId: { in: ids } } });
  await db.user.deleteMany({ where: { id: { in: ids } } });
  await db.$disconnect();
}
