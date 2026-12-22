// Local backend only. All synthetic accounts and audit records are removed in finally.
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { PrismaClient } from '@prisma/client';
const db = new PrismaClient();
const base = process.env.ADMIN_TEST_URL || 'http://127.0.0.1:3000';
const ids = [randomUUID(), randomUUID()];
const registered = [];
const tokens = ids.map(() => randomBytes(32).toString('hex'));
let original,
  changedCategory = false;
async function request(path, owner = 0, method = 'GET', body) {
  if (path === '/auth/register') { const metadata = await (await fetch(`${base}/api/legal`)).json(); body.consents = Object.fromEntries(metadata.documents.filter(document => ['terms','consent'].includes(document.key)).map(document => [document.key, { accepted: true, version: document.version, hash: document.hash }])); }
  const response = await fetch(`${base}/api${path}`, {
    method,
    headers: {
      'X-Aftertaste-Request': '1',
      'Content-Type': 'application/json',
      ...(owner === null
        ? {}
        : { Cookie: `aftertaste_session=${tokens[owner]}` }),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { status: response.status, body: await response.json() };
}
try {
  original = await db.builtInCategory.findUniqueOrThrow({
    where: { key: 'podcast' },
  });
  await db.user.createMany({
    data: ids.map((id) => ({
      id,
      handle: `qa-${id}`,
      email: `${id}@admin.test`,
      passwordHash: 'unusable-test-password',
      role: 'user',
    })),
  });
  const grant = () =>
    promisify(execFile)(process.execPath, [
      'scripts/grant-admin.mjs',
      `${ids[0]}@admin.test`,
    ]);
  await grant();
  await grant();
  assert.equal(
    (await db.user.findUniqueOrThrow({ where: { id: ids[0] } })).role,
    'admin',
  );
  assert.equal(
    await db.adminAuditLog.count({
      where: { targetId: ids[0], action: 'admin.grant' },
    }),
    1,
  );
  await db.session.createMany({
    data: ids.map((userId, i) => ({
      userId,
      tokenHash: createHash('sha256').update(tokens[i]).digest('hex'),
      expiresAt: new Date(Date.now() + 600_000),
    })),
  });
  await db.categorySetting.create({
    data: { userId: ids[1], categoryKey: 'podcast', enabled: false },
  });
  const testEntry = await db.entry.create({
    data: {
      id: randomUUID(),
      userId: ids[1],
      title: ids[1],
      type: 'film',
      director: 'Тестовый режиссёр',
      genre: 'Драма',
      plannedDate: '2026-12-10',
      status: 'plan',
      rating: null,
      review: 'PRIVATE_REVIEW',
      photos: ['PRIVATE_PHOTO'],
    },
  });
  for (const route of [
    '/admin/me',
    '/admin/summary',
    '/admin/users',
    '/admin/entries',
    `/admin/entries/${testEntry.id}`,
    '/admin/categories',
    '/admin/audit',
  ]) {
    assert.equal((await request(route, null)).status, 401, route);
    assert.equal((await request(route, 1)).status, 403, route);
    assert.equal((await request(route)).status, 200, route);
  }
  for (const route of [
    `/admin/users/${ids[1]}/status`,
    '/admin/categories/podcast',
  ]) {
    assert.equal((await request(route, null, 'PATCH', {})).status, 401);
    assert.equal((await request(route, 1, 'PATCH', {})).status, 403);
  }
  const users = await request(`/admin/users?q=${ids[1]}`);
  assert.equal(users.body.total, 1);
  assert.equal(users.body.pageSize, 20);
  assert.equal(users.body.items[0].id, ids[1]);
  assert.ok(!JSON.stringify(users.body).includes('passwordHash'));
  const entries = await request(
    `/admin/entries?q=${ids[1]}&category=film&status=plan`,
  );
  assert.equal(entries.body.total, 1);
  assert.ok(!JSON.stringify(entries.body).includes('PRIVATE_'));
  const detail = await request(`/admin/entries/${testEntry.id}`);
  assert.equal(detail.status, 200);
  assert.equal(detail.body.director, 'Тестовый режиссёр');
  assert.equal(detail.body.plannedDate, '2026-12-10');
  assert.equal(detail.body.user.id, ids[1]);
  // New accounts share reviews by default (User.reviewDefault).
  assert.equal(detail.body.effectiveReviewVisibility, 'friends');
  for (const privateField of [
    'review',
    'photos',
    'photo',
    'companions',
    'passwordHash',
  ])
    assert.ok(!(privateField in detail.body));
  assert.ok(!JSON.stringify(detail.body).includes('PRIVATE_'));
  assert.equal((await request(`/admin/entries/${randomUUID()}`)).status, 404);
  for (const query of ['page=0', 'page=10001', 'q=a&q=b'])
    assert.equal((await request(`/admin/users?${query}`)).status, 400);
  assert.equal(
    (
      await request(`/admin/users/${ids[0]}/status`, 0, 'PATCH', {
        blocked: true,
        expectedBlocked: false,
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await request(`/admin/users/${ids[1]}/status`, 0, 'PATCH', {
        blocked: true,
        expectedBlocked: false,
      })
    ).status,
    200,
  );
  assert.equal(await db.session.count({ where: { userId: ids[1] } }), 0);
  assert.equal((await request('/auth/me', 1)).status, 401);
  assert.equal(
    (
      await request(`/admin/users/${ids[1]}/status`, 0, 'PATCH', {
        blocked: true,
        expectedBlocked: false,
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await request(`/admin/users/${ids[1]}/status`, 0, 'PATCH', {
        blocked: false,
        expectedBlocked: true,
      })
    ).status,
    200,
  );
  assert.equal((await request('/auth/me', 1)).status, 401);
  const config = {
    ...original,
    name: `Тест ${ids[0].slice(0, 8)}`,
    updatedAt: original.updatedAt.toISOString(),
    defaultEnabled: !original.defaultEnabled,
  };
  const edited = await request('/admin/categories/podcast', 0, 'PATCH', config);
  assert.equal(edited.status, 200, JSON.stringify(edited.body));
  changedCategory = true;
  assert.equal(
    (await request('/admin/categories/podcast', 0, 'PATCH', config)).status,
    409,
  );
  assert.equal(
    (
      await db.categorySetting.findUniqueOrThrow({
        where: {
          userId_categoryKey: { userId: ids[1], categoryKey: 'podcast' },
        },
      })
    ).enabled,
    false,
  );
  const handle = `qa-${randomUUID()}`,
    email = `${handle}@admin.test`;
  const response = await request('/auth/register', null, 'POST', {
    email,
    handle,
    firstName: 'Анна',
    lastName: 'Тестова',
    password: 'TestPassword123',
    role: 'admin',
  });
  assert.equal(response.status, 201, JSON.stringify(response.body));
  const account = await db.user.findUniqueOrThrow({ where: { email } });
  registered.push(account.id);
  assert.equal(account.role, 'user');
  assert.equal(
    (
      await db.categorySetting.findUniqueOrThrow({
        where: {
          userId_categoryKey: { userId: account.id, categoryKey: 'podcast' },
        },
      })
    ).enabled,
    config.defaultEnabled,
  );
  const logs = await db.adminAuditLog.findMany({ where: { actorId: ids[0] } });
  assert.deepEqual(logs.map((log) => log.action).sort(), [
    'category.update',
    'user.block',
    'user.unblock',
  ]);
  await db.user.update({ where: { id: ids[0] }, data: { role: 'user' } });
  assert.equal(
    (await request('/admin/me')).status,
    403,
    'role checked on every request',
  );
  console.log(
    'PASS admin HTTP: 401/403 guards, safe list projection, pagination, filters, blocking/session revocation, stale changes, audit, category defaults, registration role injection, role revocation',
  );
} finally {
  if (changedCategory)
    await db.builtInCategory.update({
      where: { key: original.key },
      data: original,
    });
  await db.adminAuditLog.deleteMany({
    where: {
      OR: [
        { actorId: { in: ids } },
        { targetType: 'user', targetId: { in: ids } },
      ],
    },
  });
  await db.entry.deleteMany({ where: { userId: { in: ids } } });
  await db.user.deleteMany({ where: { id: { in: [...ids, ...registered] } } });
  await db.$disconnect();
}
