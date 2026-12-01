// Run against an isolated/local backend using the same DATABASE_URL.
// Creates synthetic users and sessions, and removes only those fixtures in finally.
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const base = process.env.RANDOM_PLAN_TEST_URL || 'http://127.0.0.1:3000';
const owners = [randomUUID(), randomUUID()];
const tokens = owners.map(() => randomBytes(32).toString('hex'));
async function request(owner, query = '') {
  const response = await fetch(`${base}/api/entries/random${query}`, {
    headers: owner === null ? {} : { Cookie: `aftertaste_session=${tokens[owner]}` },
  });
  return { status: response.status, body: await response.json() };
}
try {
  await prisma.user.createMany({ data: owners.map(id => ({ id, handle: `qa-${id}`, email: `${id}@random-plan.test`, passwordHash: 'unusable-test-password' })) });
  await prisma.session.createMany({ data: owners.map((userId, index) => ({ userId, tokenHash: createHash('sha256').update(tokens[index]).digest('hex'), expiresAt: new Date(Date.now() + 60_000) })) });
  const plan = (userId, title, type = 'film') => ({ id: randomUUID(), userId, title, type, status: 'plan', rating: null, review: '', month: null });
  const plans = [plan(owners[0], 'Вечер А'), plan(owners[0], 'Вечер Б'), plan(owners[1], 'Чужой вечер'), plan(owners[0], 'Книга на вечер', 'book')];
  plans[0].genre = 'Комедия';
  plans[1].genre = 'Драма';
  plans[2].genre = 'Секретный жанр';
  await prisma.entry.createMany({ data: [...plans, { ...plan(owners[0], 'Уже посмотрено'), status: 'done', rating: 8, month: '2026-12' }] });
  assert.equal((await request(null)).status, 401);
  const optionsResponse = await fetch(`${base}/api/entries/random/options`, { headers: { Cookie: `aftertaste_session=${tokens[0]}` } });
  assert.equal(optionsResponse.status, 200);
  const options = await optionsResponse.json();
  assert.equal(options.categories.find(item => item.key === 'film').total, 2);
  assert.ok(!JSON.stringify(options).includes('Секретный жанр'));
  assert.equal((await fetch(`${base}/api/entries/random/options`)).status, 401);
  assert.equal((await request(0, `?category=film&genre=${encodeURIComponent('Комедия')}&genre=${encodeURIComponent('Драма')}`)).body.total, 2);
  assert.equal((await request(0, `?category=film&genre=${encodeURIComponent('Комедия')}`)).body.entry.id, plans[0].id);
  const first = await request(0, '?category=film');
  assert.equal(first.status, 200);
  assert.equal(first.body.total, 2);
  assert.ok(first.body.preview.length <= 8 && first.body.preview.every(item => plans.slice(0, 2).some(plan => plan.id === item.id)));
  assert.ok(plans.slice(0, 2).some(entry => entry.id === first.body.entry.id));
  const next = await request(0, `?category=film&excludeId=${encodeURIComponent(first.body.entry.id)}`);
  assert.equal(next.status, 200);
  assert.notEqual(next.body.entry.id, first.body.entry.id);
  const single = await request(1, '?category=film');
  assert.equal(single.body.total, 1);
  assert.equal(single.body.entry.id, plans[2].id);
  const empty = await request(0, '?category=series');
  assert.deepEqual(empty.body, { entry: null, total: 0 });
  assert.equal((await request(0, '?status=done')).status, 400);
  assert.equal((await request(0, '?excludeId=a&excludeId=b')).status, 400);
  const filtered = await request(0, `?category=film&q=${encodeURIComponent('Вечер Б')}`);
  assert.equal(filtered.body.entry.id, plans[1].id);
  assert.equal(await prisma.entry.count({ where: { userId: { in: owners }, status: 'plan' } }), 4);
  console.log('PASS HTTP random-plan route, authentication, user isolation, search/category, no repeat, single/empty result, invalid parameters, read-only selection');
} finally {
  await prisma.entry.deleteMany({ where: { userId: { in: owners } } });
  await prisma.session.deleteMany({ where: { userId: { in: owners } } });
  await prisma.user.deleteMany({ where: { id: { in: owners } } });
  await prisma.$disconnect();
}
