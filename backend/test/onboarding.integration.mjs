// Run against the local backend. All synthetic accounts are removed in finally.
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
const db = new PrismaClient();
const base = process.env.ONBOARDING_TEST_URL || 'http://127.0.0.1:3000';
const ids = [];
async function request(path, method = 'GET', body, token) {
  const response = await fetch(`${base}/api${path}`, {
    method, headers: { 'X-Aftertaste-Request': '1', 'Content-Type': 'application/json', ...(token ? { Cookie: `aftertaste_session=${token}` } : {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  return { status: response.status, headers: response.headers, body: await response.json() };
}
try {
  const legacy = await db.user.create({ data: { email: `${randomUUID()}@onboarding.test`, handle: `qa-${randomUUID()}`, passwordHash: 'synthetic-only' } });
  ids.push(legacy.id);
  assert.equal(legacy.onboardingCompleted, true, 'Existing/default accounts should not be onboarded');
  const legacyToken = randomBytes(32).toString('hex');
  await db.session.create({ data: { userId: legacy.id, tokenHash: createHash('sha256').update(legacyToken).digest('hex'), expiresAt: new Date(Date.now() + 600000) } });
  const metadata = await request('/legal');
  const consents = Object.fromEntries(metadata.body.documents.filter(document => ['terms', 'consent'].includes(document.key)).map(document => [document.key, { accepted: true, version: document.version, hash: document.hash }]));
  const registered = await request('/auth/register', 'POST', { email: `${randomUUID()}@onboarding.test`, handle: `qa-${randomUUID()}`, password: 'TestPassword123', firstName: 'Анна', lastName: 'Тестова', consents });
  assert.equal(registered.status, 201);
  ids.push(registered.body.id);
  const token = registered.headers.get('set-cookie').match(/aftertaste_session=([^;]+)/)[1];
  assert.equal((await request('/account/settings', 'GET', undefined, token)).body.onboardingCompleted, false);
  assert.equal((await request('/account/settings', 'GET', undefined, legacyToken)).body.onboardingCompleted, true);
  assert.equal((await request('/account/categories', 'PATCH', { keys: ['book'] })).status, 401);
  assert.equal((await request('/account/onboarding/complete', 'POST')).status, 401);
  const custom = await db.customCategory.create({ data: { userId: registered.body.id, name: 'Фестивали', normalizedName: 'фестивали' } });
  await db.categorySetting.update({ where: { userId_categoryKey: { userId: registered.body.id, categoryKey: 'book' } }, data: { reviewVisibility: 'friends' } });
  const changed = await request('/account/categories', 'PATCH', { keys: ['book', 'film'] }, token);
  assert.equal(changed.status, 200);
  assert.deepEqual(changed.body.categories.filter(category => category.enabled && !category.custom).map(category => category.key).sort(), ['book', 'film']);
  assert.equal(changed.body.categories.find(category => category.key === 'book').reviewVisibility, 'friends');
  assert.equal(changed.body.categories.find(category => category.key === `custom:${custom.id}`).enabled, true);
  assert.equal(changed.body.onboardingCompleted, false, 'Category selection alone does not finish onboarding');
  const before = await db.categorySetting.findMany({ where: { userId: registered.body.id }, orderBy: { categoryKey: 'asc' } });
  for (const body of [null, {}, { keys: [] }, { keys: ['missing'] }, { keys: ['book', 'book'] }, { keys: [`custom:${custom.id}`] }, { keys: [true] }]) {
    assert.equal((await request('/account/categories', 'PATCH', body, token)).status, 400);
    assert.deepEqual(await db.categorySetting.findMany({ where: { userId: registered.body.id }, orderBy: { categoryKey: 'asc' } }), before, 'Invalid selection must not partly update preferences');
  }
  assert.equal((await request('/account/onboarding/complete', 'POST', undefined, token)).body.onboardingCompleted, true);
  assert.equal((await request('/account/onboarding/complete', 'POST', undefined, token)).body.onboardingCompleted, true, 'Completion is idempotent');
  assert.equal((await request('/account/settings', 'GET', undefined, token)).body.onboardingCompleted, true, 'Completion survives a restored session');
  assert.deepEqual(await db.categorySetting.findMany({ where: { userId: registered.body.id }, orderBy: { categoryKey: 'asc' } }), before, 'Completion preserves selected categories');
  assert.equal((await db.user.findUniqueOrThrow({ where: { id: legacy.id } })).onboardingCompleted, true);
  assert.equal(await db.categorySetting.count({ where: { userId: legacy.id } }), 0, 'Another account is unchanged');
  console.log('PASS onboarding: registration, existing accounts, authentication, category validation/atomicity/privacy/custom categories, completion persistence/idempotency and isolation');
} finally {
  await db.user.deleteMany({ where: { id: { in: ids } } });
  await db.$disconnect();
}
