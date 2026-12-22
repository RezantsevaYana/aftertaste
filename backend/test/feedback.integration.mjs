// Local backend only. Synthetic accounts and their messages are removed in finally.
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
const base = process.env.FEEDBACK_TEST_URL || 'http://127.0.0.1:3000';
if (!['localhost', '127.0.0.1'].includes(new URL(base).hostname))
  throw new Error('Local backend only');
const db = new PrismaClient();
const ids = [randomUUID(), randomUUID()]; // admin, user
const tokens = ids.map(() => randomBytes(32).toString('hex'));
const png =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
async function request(path, owner, method = 'GET', body) {
  const response = await fetch(`${base}/api${path}`, {
    method,
    headers: {
      'X-Aftertaste-Request': '1',
      'Content-Type': 'application/json',
      ...(owner === null ? {} : { Cookie: `aftertaste_session=${tokens[owner]}` }),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : undefined };
}
try {
  await db.user.createMany({
    data: ids.map((id, i) => ({
      id,
      handle: `qa-${id}`,
      email: `${id}@feedback.test`,
      passwordHash: 'unusable-test-password',
      role: i ? 'user' : 'admin',
    })),
  });
  await db.session.createMany({
    data: ids.map((userId, i) => ({
      userId,
      tokenHash: createHash('sha256').update(tokens[i]).digest('hex'),
      expiresAt: new Date(Date.now() + 60_000),
    })),
  });
  const message = { id: randomUUID(), kind: 'bug', text: ' Кнопка не нажимается ', photos: [png] };
  assert.equal((await request('/feedback', null, 'POST', message)).status, 401);
  assert.equal((await request('/feedback', 1, 'POST', { ...message, kind: 'x' })).status, 400);
  assert.equal((await request('/feedback', 1, 'POST', message)).status, 204);
  // A repeated request after a dropped connection does not create a duplicate.
  assert.equal((await request('/feedback', 1, 'POST', message)).status, 204);
  assert.equal(await db.feedback.count({ where: { userId: ids[1] } }), 1);
  assert.equal((await request('/feedback', 0, 'POST', message)).status, 409);
  // Simultaneous repeats too.
  const twin = { id: randomUUID(), kind: 'idea', text: 'Тёмная тема' };
  const twins = await Promise.all([1, 1, 1].map((owner) => request('/feedback', owner, 'POST', twin)));
  assert.deepEqual(twins.map((item) => item.status), [204, 204, 204]);
  assert.equal(await db.feedback.count({ where: { userId: ids[1] } }), 2);

  assert.equal((await request('/admin/feedback', 1)).status, 403);
  assert.equal((await request(`/admin/feedback/${message.id}`, 1)).status, 403);
  const list = (await request('/admin/feedback?kind=bug', 0)).body;
  const listed = list.items.find((item) => item.id === message.id);
  assert.equal(listed.text, 'Кнопка не нажимается');
  assert.equal(listed.photoCount, 1);
  assert.equal('photos' in listed, false);
  assert.ok(list.items.every((item) => item.kind === 'bug'));
  assert.equal((await request('/admin/feedback?kind=x', 0)).status, 400);
  assert.deepEqual((await request(`/admin/feedback/${message.id}`, 0)).body.photos, [png]);
  assert.equal((await request(`/admin/feedback/${randomUUID()}`, 0)).status, 404);

  // «Сделано»: only admins, boolean only, the list filters by it, repeats keep the time, audit without text.
  const status = (id, owner, body) => request(`/admin/feedback/${id}/status`, owner, 'PATCH', body);
  assert.equal((await status(message.id, 1, { resolved: true })).status, 403);
  assert.equal((await status(message.id, 0, { resolved: 'yes' })).status, 400);
  assert.equal((await status(randomUUID(), 0, { resolved: true })).status, 404);
  const resolved = await status(message.id, 0, { resolved: true });
  assert.equal(resolved.status, 200);
  assert.ok(resolved.body.resolvedAt);
  assert.equal((await status(message.id, 0, { resolved: true })).body.resolvedAt, resolved.body.resolvedAt);
  const ids_ = (query) => request(`/admin/feedback?${query}`, 0).then((r) => r.body.items.map((item) => item.id));
  assert.ok((await ids_('status=resolved')).includes(message.id));
  assert.ok(!(await ids_('status=open')).includes(message.id));
  assert.ok((await ids_('status=open')).includes(twin.id));
  assert.equal((await request('/admin/feedback?status=x', 0)).status, 400);
  assert.equal((await status(message.id, 0, { resolved: false })).body.resolvedAt, null);
  assert.deepEqual(
    (await db.adminAuditLog.findMany({ where: { targetId: message.id }, orderBy: { createdAt: 'asc' } })).map((row) => row.action),
    ['feedback.resolve', 'feedback.reopen'],
  );
  // Deleting a message: only admins, then it is gone and the audit keeps no text.
  assert.equal((await request(`/admin/feedback/${twin.id}`, 1, 'DELETE')).status, 403);
  assert.equal((await request(`/admin/feedback/${twin.id}`, 0, 'DELETE')).status, 200);
  assert.equal((await request(`/admin/feedback/${twin.id}`, 0, 'DELETE')).status, 404);
  assert.equal(await db.feedback.count({ where: { id: twin.id } }), 0);
  const audit = await db.adminAuditLog.findFirst({ where: { targetId: twin.id, action: 'feedback.delete' } });
  assert.deepEqual(audit.before, { kind: 'idea', resolved: false });
  assert.ok(!JSON.stringify(audit).includes('Тёмная тема'));

  // The hourly limit counts stored messages: one of the two was deleted above, so nine more fit.
  for (let i = 0; i < 9; i++)
    assert.equal((await request('/feedback', 1, 'POST', { ...twin, id: randomUUID() })).status, 204);
  assert.equal((await request('/feedback', 1, 'POST', { ...twin, id: randomUUID() })).status, 429);

  const deleted = await request(`/admin/users/${ids[1]}`, 0, 'DELETE', {
    confirmEmail: `${ids[1]}@feedback.test`,
    userRequestConfirmed: true,
  });
  assert.equal(deleted.status, 200);
  assert.equal(await db.feedback.count({ where: { id: message.id } }), 0);
  console.log('Feedback integration: OK');
} finally {
  await db.adminAuditLog.deleteMany({ where: { OR: [{ targetId: { in: ids } }, { targetType: 'feedback', actorId: ids[0] }] } });
  await db.user.deleteMany({ where: { id: { in: ids } } });
  await db.$disconnect();
}
