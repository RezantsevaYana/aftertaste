// Local backend only. Synthetic users and evidence are removed in finally.
import assert from 'node:assert/strict';
import { createHash, randomUUID, randomBytes } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
const db = new PrismaClient();
const base = process.env.LEGAL_TEST_URL || 'http://127.0.0.1:3000';
const ids = [randomUUID(), randomUUID()];
let registeredId;
const tokens = ids.map(() => randomBytes(32).toString('hex'));
async function request(path, method = 'GET', body, token) {
  const response = await fetch(`${base}/api${path}`, {
    method,
    headers: {
      'X-Aftertaste-Request': '1',
      'Content-Type': 'application/json',
      ...(token ? { Cookie: `aftertaste_session=${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await response.text();
  return {
    status: response.status,
    headers: response.headers,
    body: text ? JSON.parse(text) : null,
  };
}
try {
  const metadata = await request('/legal');
  assert.equal(metadata.status, 200);
  assert.equal(metadata.headers.get('set-cookie'), null);
  const consents = Object.fromEntries(
    metadata.body.documents
      .filter((document) => ['terms', 'consent'].includes(document.key))
      .map((document) => [
        document.key,
        { accepted: true, version: document.version, hash: document.hash },
      ]),
  );
  for (const document of metadata.body.documents) {
    const loaded = await request(`/legal/${document.key}`);
    assert.equal(loaded.status, 200);
    assert.equal(
      createHash('sha256').update(loaded.body.text).digest('hex'),
      document.hash,
    );
  }
  assert.equal((await request('/legal/unknown')).status, 404);
  assert.equal((await request('/legal/acceptance')).status, 401);
  const email = `${randomUUID()}@legal.test`,
    handle = `qa-${randomUUID()}`;
  const body = {
    email,
    handle,
    password: 'TestPassword123',
    firstName: 'Анна',
    lastName: 'Тестова',
  };
  assert.equal((await request('/auth/register', 'POST', body)).status, 400);
  assert.equal(
    (
      await request('/auth/register', 'POST', {
        ...body,
        consents: {
          ...consents,
          consent: { ...consents.consent, accepted: false },
        },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await request('/auth/register', 'POST', {
        ...body,
        consents: {
          ...consents,
          consent: { ...consents.consent, hash: 'forged' },
        },
      })
    ).status,
    409,
  );
  assert.equal(await db.user.count({ where: { email } }), 0);
  const created = await request('/auth/register', 'POST', {
    ...body,
    consents,
    acceptedAt: '1900-01-01',
    documentText: 'forged',
  });
  assert.equal(created.status, 201);
  registeredId = created.body.id;
  const cookie = created.headers.get('set-cookie');
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=Lax/i);
  assert.match(cookie, /Max-Age=2592000/);
  assert.ok(!cookie.includes('TestPassword123'));
  const registeredToken = cookie.match(/aftertaste_session=([^;]+)/)[1];
  const records = await db.legalAcceptance.findMany({
    where: { userId: registeredId },
  });
  assert.equal(records.length, 2);
  for (const record of records) {
    assert.equal(record.source, 'registration');
    assert.equal(
      record.documentHash,
      createHash('sha256').update(record.documentText).digest('hex'),
    );
    assert.ok(record.acceptedAt.getTime() > Date.now() - 60000);
  }
  assert.equal(
    (await request('/legal/acceptance', 'GET', undefined, registeredToken)).body
      .accepted,
    true,
  );
  await db.user.createMany({
    data: ids.map((id, i) => ({
      id,
      handle: `qa-${id}`,
      email: `${id}@legal.test`,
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
  assert.equal(
    (await request('/legal/acceptance', 'GET', undefined, tokens[1])).body
      .accepted,
    false,
    'No fabricated evidence for old users',
  );
  assert.equal(
    (await request('/legal/acceptance', 'POST', { consents }, tokens[1]))
      .status,
    201,
  );
  assert.equal(
    (await request('/legal/acceptance', 'POST', { consents }, tokens[1]))
      .status,
    201,
  );
  assert.equal(
    await db.legalAcceptance.count({ where: { userId: ids[1] } }),
    2,
    'Repeat does not duplicate evidence',
  );
  assert.equal(
    await db.legalAcceptance.count({ where: { userId: ids[0] } }),
    0,
    'Proof cannot be attached to another user',
  );
  const deleted = await request(
    `/admin/users/${registeredId}`,
    'DELETE',
    { confirmEmail: email, userRequestConfirmed: true },
    tokens[0],
  );
  assert.equal(deleted.status, 200);
  assert.equal(
    await db.legalAcceptance.count({ where: { userId: registeredId } }),
    0,
  );
  const logout = await request('/auth/logout', 'POST', {}, tokens[1]);
  assert.equal(logout.status, 204);
  assert.match(logout.headers.get('set-cookie'), /aftertaste_session=;/);
  console.log(
    'PASS legal/cookie HTTP: public documents/hash, no cookie before auth, strict separate checks, stale version rejection, atomic server evidence, exact text/server time, existing accounts/repeat/isolation, cookie flags/expiry/logout, account deletion cascade',
  );
} finally {
  await db.adminAuditLog.deleteMany({ where: { actorId: { in: ids } } });
  await db.user.deleteMany({
    where: { id: { in: [...ids, ...(registeredId ? [registeredId] : [])] } },
  });
  await db.$disconnect();
}
