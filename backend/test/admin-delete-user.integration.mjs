// Local backend only: synthetic accounts, relationships and entries, cleaned in finally.
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
const db = new PrismaClient();
const ids = Array.from({ length: 4 }, () => randomUUID());
const tokens = ids.map(() => randomBytes(32).toString('hex'));
const email = `${ids[1]}@delete-user.test`;
const base = process.env.ADMIN_TEST_URL || 'http://127.0.0.1:3000';
async function request(owner, method = 'DELETE', body = {}, extra = {}) {
  const response = await fetch(`${base}/api/admin/users/${ids[1]}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-Aftertaste-Request': '1',
      ...(owner === null
        ? {}
        : { Cookie: `aftertaste_session=${tokens[owner]}` }),
      ...extra,
    },
    ...(method === 'GET' || method === 'HEAD'
      ? {}
      : { body: JSON.stringify(body) }),
  });
  return { status: response.status, body: await response.json() };
}
try {
  await db.user.createMany({
    data: ids.map((id, i) => ({
      id,
      handle: `qa-${id}`,
      email: `${id}@delete-user.test`,
      passwordHash: 'unusable',
      role: i === 0 ? 'admin' : 'user',
    })),
  });
  await db.session.createMany({
    data: ids.map((userId, i) => ({
      userId,
      tokenHash: createHash('sha256').update(tokens[i]).digest('hex'),
      expiresAt: new Date(Date.now() + 600000),
    })),
  });
  await db.passwordReset.create({
    data: {
      userId: ids[1],
      tokenHash: randomUUID(),
      expiresAt: new Date(Date.now() + 600000),
    },
  });
  const custom = await db.customCategory.create({
    data: { userId: ids[1], name: 'Личное', normalizedName: 'личное' },
  });
  await db.categorySetting.create({
    data: { userId: ids[1], categoryKey: `custom:${custom.id}`, enabled: true },
  });
  const own = await db.entry.create({
    data: {
      id: randomUUID(),
      userId: ids[1],
      title: 'Удаляемая запись',
      type: 'custom',
      customCategoryId: custom.id,
      rating: 8,
      month: '2026-12',
      review: 'PRIVATE_REVIEW',
      photos: ['PRIVATE_PHOTO'],
      status: 'done',
    },
  });
  const copy = await db.entry.create({
    data: {
      id: randomUUID(),
      userId: ids[2],
      title: 'Сохранённая копия',
      type: 'book',
      rating: 9,
      month: '2026-12',
      review: 'Чужой отзыв должен остаться',
      sourceUserId: ids[1],
      sourceKind: 'collection',
      sourceEntryKey: own.id,
      companions: [
        { userId: ids[1], name: 'Удаляемое имя' },
        { userId: null, name: 'Личная пометка' },
      ],
    },
  });
  const [lowId, highId] = [ids[1], ids[2]].sort((a, b) =>
    a < b ? -1 : a > b ? 1 : 0,
  );
  await db.friendship.create({
    data: { lowId, highId, requestedById: ids[1], accepted: true },
  });
  await db.follow.createMany({
    data: [
      { followerId: ids[1], followingId: ids[2] },
      { followerId: ids[2], followingId: ids[1] },
    ],
  });
  await db.recommendation.createMany({
    data: [
      {
        senderId: ids[1],
        recipientId: ids[2],
        sourceKey: 'out',
        snapshot: { title: 'Книга' },
        entryId: own.id,
      },
      {
        senderId: ids[2],
        recipientId: ids[1],
        sourceKey: 'in',
        snapshot: { title: 'Книга' },
      },
      {
        senderId: ids[2],
        recipientId: ids[3],
        sourceKey: 'unrelated',
        snapshot: { title: 'Другая книга' },
      },
    ],
  });
  await db.recommendation.create({
    data: {
      kind: 'companion',
      senderId: ids[1],
      recipientId: ids[2],
      entryId: own.id,
      sourceKey: `companion:${own.id}`,
      snapshot: { type: 'custom', title: 'Вместе' },
    },
  });
  const confirmation = { confirmEmail: email, userRequestConfirmed: true };
  assert.equal((await request(null, 'DELETE', confirmation)).status, 401);
  assert.equal((await request(2, 'DELETE', confirmation)).status, 403);
  assert.equal(
    (await request(0, 'DELETE', confirmation, { 'X-Aftertaste-Request': '' }))
      .status,
    403,
  );
  for (const body of [{}, { ...confirmation, userRequestConfirmed: false }])
    assert.equal((await request(0, 'DELETE', body)).status, 400);
  assert.equal(
    (
      await request(0, 'DELETE', {
        ...confirmation,
        confirmEmail: 'wrong@example.test',
      })
    ).status,
    409,
  );
  assert.equal(await db.entry.count({ where: { userId: ids[1] } }), 1);
  for (const id of [ids[0]]) {
    const response = await fetch(`${base}/api/admin/users/${id}`, {
      method: 'DELETE',
      headers: {
        'X-Aftertaste-Request': '1',
        'Content-Type': 'application/json',
        Cookie: `aftertaste_session=${tokens[0]}`,
      },
      body: JSON.stringify({
        confirmEmail: `${id}@delete-user.test`,
        userRequestConfirmed: true,
      }),
    });
    assert.equal(response.status, 400);
  }
  const result = await request(0, 'DELETE', confirmation);
  assert.equal(result.status, 200, JSON.stringify(result));
  assert.deepEqual(result.body, { deleted: true, entriesDeleted: 1 });
  assert.equal(await db.user.count({ where: { id: ids[1] } }), 0);
  for (const table of [
    'entry',
    'session',
    'passwordReset',
    'categorySetting',
    'customCategory',
  ])
    assert.equal(
      await db[table].count({ where: { userId: ids[1] } }),
      0,
      table,
    );
  assert.equal(
    await db.friendship.count({
      where: { OR: [{ lowId: ids[1] }, { highId: ids[1] }] },
    }),
    0,
  );
  assert.equal(
    await db.follow.count({
      where: { OR: [{ followerId: ids[1] }, { followingId: ids[1] }] },
    }),
    0,
  );
  assert.equal(
    await db.recommendation.count({
      where: { OR: [{ senderId: ids[1] }, { recipientId: ids[1] }] },
    }),
    0,
  );
  assert.equal(
    await db.recommendation.count({
      where: { senderId: ids[2], recipientId: ids[3] },
    }),
    1,
  );
  const kept = await db.entry.findUniqueOrThrow({ where: { id: copy.id } });
  assert.equal(kept.review, 'Чужой отзыв должен остаться');
  assert.equal(kept.rating, 9);
  assert.equal(kept.sourceUserId, null);
  assert.equal(kept.sourceKind, null);
  assert.equal(kept.sourceEntryKey, null);
  assert.deepEqual(kept.companions, [
    { userId: null, name: 'Пользователь удалён' },
    { userId: null, name: 'Личная пометка' },
  ]);
  const auth = await fetch(`${base}/api/auth/me`, {
    headers: { Cookie: `aftertaste_session=${tokens[1]}` },
  });
  assert.equal(auth.status, 401);
  const audit = await db.adminAuditLog.findMany({
    where: { action: 'user.delete', targetId: ids[1] },
  });
  assert.equal(audit.length, 1);
  assert.ok(!JSON.stringify(audit).includes(email));
  assert.ok(!JSON.stringify(audit).includes('PRIVATE_'));
  assert.equal((await request(0, 'DELETE', confirmation)).status, 404);
  console.log(
    'PASS account deletion: access/CSRF, explicit confirmation, email mismatch, admin protection, data/session/social cleanup, surviving copies and unrelated recommendations, companion anonymization, minimal audit, repeat 404',
  );
} finally {
  await db.adminAuditLog.deleteMany({ where: { actorId: { in: ids } } });
  await db.entry.deleteMany({ where: { userId: { in: ids } } });
  await db.user.deleteMany({ where: { id: { in: ids } } });
  await db.$disconnect();
}
