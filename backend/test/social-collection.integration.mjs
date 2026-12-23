// A friend's collection: plans shared by default, what the viewer already has, «Уже знакомо».
// Run: node test/social-collection.integration.mjs (SOCIAL_TEST_URL to change the address).
// Every synthetic account is deleted through DELETE /api/auth/account in finally.
import assert from 'node:assert/strict'
import { randomUUID, randomBytes } from 'node:crypto'
const BASE = process.env.SOCIAL_TEST_URL || 'http://localhost:8080'
if (!['localhost', '127.0.0.1', '[::1]'].includes(new URL(BASE).hostname)) throw new Error('Только локальный адрес')
const created = []
async function api(path, method = 'GET', body, cookie) {
  const res = await fetch(`${BASE}/api${path}`, {
    method,
    headers: { 'X-Aftertaste-Request': '1', 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  })
  const text = await res.text()
  let json; try { json = JSON.parse(text) } catch { json = text }
  return { status: res.status, body: json, cookie: res.headers.get('set-cookie')?.split(';')[0] }
}
const legal = await api('/legal')
const consents = Object.fromEntries(legal.body.documents.filter(d => ['terms', 'consent'].includes(d.key)).map(d => [d.key, { accepted: true, version: d.version, hash: d.hash }]))
async function user(first) {
  const password = `Qa-${randomBytes(9).toString('base64url')}1`
  const handle = `qa-${randomUUID().slice(0, 8)}`
  const r = await api('/auth/register', 'POST', { email: `qa-${randomUUID().slice(0, 8)}@aftertaste.test`, handle, password, firstName: first, lastName: 'Тест', consents })
  assert.equal(r.status, 201, JSON.stringify(r.body))
  const me = await api('/auth/me', 'GET', undefined, r.cookie)
  const account = { cookie: r.cookie, id: me.body.user?.id ?? me.body.id, password }
  created.push(account)
  return account
}
const entry = (title, status = 'done') => ({ id: randomUUID(), type: 'book', title, author: 'Автор', status, rating: status === 'done' ? 8 : null, month: status === 'done' ? '2026-11' : null, review: '', reviewVisibility: 'inherit' })
const impression = (title) => ({ type: 'book', title, author: 'Автор', status: 'done', rating: 7, month: '2026-10', review: '', photos: [], reviewVisibility: 'inherit', useSourceCategory: false })
const ok = (name) => console.log('✓', name)
try {
  const A = await user('Аня'), B = await user('Боря'), C = await user('Вика')
  const settings = await api('/account/settings', 'GET', undefined, A.cookie)
  assert.equal(settings.body.plansVisible, true); ok('новый аккаунт показывает планы друзьям')
  // Demo mode: everything friends see is open to every user (OPEN_PROFILES).
  const open = settings.body.profilesOpen
  assert.ok(settings.body.categories.every(c => c.reviewVisibility === 'friends')); ok('у нового аккаунта рецензии открыты по умолчанию')

  const plan = (await api('/entries', 'POST', entry('План друга', 'plan'), A.cookie)).body
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
  const doneRes = await api('/entries', 'POST', { ...entry('Впечатление друга'), photos: [png] }, A.cookie)
  assert.equal(doneRes.status, 201, JSON.stringify(doneRes.body)); const done = doneRes.body
  const shared = (await api('/entries', 'POST', entry('Общий план', 'plan'), A.cookie)).body
  await api(`/social/friends/${B.id}`, 'POST', {}, A.cookie)
  await api(`/social/friends/${A.id}/accept`, 'POST', {}, B.cookie)
  // B already plans one of A's works.
  await api('/entries', 'POST', entry('Общий план', 'plan'), B.cookie)

  let profile = await api(`/social/people/${A.id}`, 'GET', undefined, B.cookie)
  assert.equal(profile.body.canViewPlans, true)
  const status = (id) => profile.body.entries.find(e => e.id === id)?.ownStatus
  assert.equal(status(plan.id), null); assert.equal(status(shared.id), 'plan'); ok('у записей друга есть отметка «что уже есть у меня»')
  assert.equal(profile.body.entries.find(e => e.id === done.id).photos?.length, 1)
  const stranger = await api(`/social/people/${A.id}`, 'GET', undefined, C.cookie)
  assert.equal(Boolean(stranger.body.entries.find(e => e.id === done.id).photos), open); ok(open ? 'демо: фото видят и не-друзья' : 'фото видит друг, но не посторонний')

  const known = (id, body, cookie = B.cookie) => api(`/social/people/${A.id}/entries/${id}/known`, 'POST', body, cookie)
  assert.equal((await known(plan.id, {})).status, 400); ok('без формы впечатление не сохраняется')
  assert.equal((await known(plan.id, { ...impression('План друга'), month: '2099-01' })).status, 400); ok('дата из будущего отклоняется')
  if (!open) { assert.equal((await known(plan.id, impression('План друга'), C.cookie)).status, 404); ok('чужой план недоступен не-другу') }
  const saved = await known(plan.id, impression('План друга'))
  assert.equal(saved.status, 201, JSON.stringify(saved.body)); assert.equal(saved.body.created, true)
  const mine = (await api('/entries?status=done', 'GET', undefined, B.cookie)).body.entries
  const own = mine.find(e => e.id === saved.body.id)
  assert.equal(own.rating, 7); assert.ok(!own.source); ok('«Уже знакомо» создаёт своё впечатление без источника')

  const converted = await known(shared.id, impression('Общий план'))
  assert.equal(converted.status, 201); assert.equal(converted.body.created, false)
  const plans = (await api('/entries?status=plan', 'GET', undefined, B.cookie)).body.entries
  assert.equal(plans.length, 0); ok('свой план того же произведения стал впечатлением, без дубля')

  assert.equal((await known(plan.id, impression('План друга'))).status, 409); ok('повтор — конфликт')
  profile = await api(`/social/people/${A.id}`, 'GET', undefined, B.cookie)
  assert.equal(status(plan.id), 'done'); assert.equal(status(done.id), null); ok('после ответа запись друга отмечена как «во впечатлениях»')

  await api('/account/privacy', 'PATCH', { plansVisible: false }, A.cookie)
  assert.equal((await known(shared.id, impression('Общий план'))).status, 404); ok('скрытые планы недоступны и для «Уже знакомо»')
  // «В мои планы» copies the photos by default; «Взять фото» off copies none.
  const copy = (id, body, cookie = B.cookie) => api(`/social/people/${A.id}/entries/${id}/plan`, 'POST', body, cookie)
  const ownPlan = async (id, cookie = B.cookie) => (await api('/entries?status=plan', 'GET', undefined, cookie)).body.entries.find(e => e.id === id)
  const copied = await copy(done.id, {})
  assert.equal(copied.status, 201, JSON.stringify(copied.body))
  assert.deepEqual((await ownPlan(copied.body.id)).photos, [png]); ok('фото друга копируются в план по умолчанию')
  const other = (await api('/entries', 'POST', { ...entry('Ещё впечатление'), photos: [png] }, A.cookie)).body
  const bare = await copy(other.id, { withPhotos: false })
  assert.ok(!(await ownPlan(bare.body.id)).photos); ok('«Взять фото» выключено — план без фото')
  if (!open) {
    const foreign = await copy(other.id, { withPhotos: true }, C.cookie)
    assert.ok(!(await ownPlan(foreign.body.id, C.cookie)).photos); ok('не-друг не получает фото, которых не видит')
  }
  console.log('PASS social collection: plans by default, photos for friends, own status, known from collection, photos copied')
} finally {
  for (const account of created) await api('/auth/account', 'DELETE', { password: account.password }, account.cookie).catch(() => {})
}
