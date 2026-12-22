// Notifications, advice statuses, search and directory privacy and self-service deletion against a local deployment.
// Run: node test/social-notifications.integration.mjs (SOCIAL_TEST_URL to change the address).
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
  const account = { cookie: r.cookie, id: me.body.user?.id ?? me.body.id, password, handle }
  created.push(account)
  return account
}
const ok = (name) => console.log('✓', name)
try {
const A = await user('Аня'), B = await user('Боря'), C = await user('Вика')

// Friend request reaches the recipient's notifications; counts split incoming/outgoing.
await api(`/social/friends/${B.id}`, 'POST', {}, A.cookie)
let nb = await api('/social/notifications', 'GET', undefined, B.cookie)
assert.equal(nb.body.requests.length, 1); assert.equal(nb.body.requests[0].person.id, A.id); ok('заявка видна получателю в уведомлениях')
const reqA = await api('/social/people?tab=requests&q=', 'GET', undefined, A.cookie)
assert.equal(reqA.body.counts.requests, 0); assert.equal(reqA.body.counts.outgoing, 1); ok('у отправителя заявка считается исходящей')

// Empty search lists everyone who can be found; hidden users are not listed.
async function directory(cookie) {
  const ids = []
  let cursor = ''
  for (let page = 0; page < 50; page++) {
    const r = await api(`/social/people?tab=search&q=${cursor ? `&cursor=${cursor}` : ''}`, 'GET', undefined, cookie)
    assert.equal(r.status, 200); ids.push(...r.body.users.map(u => u.id))
    if (!r.body.nextCursor) return ids
    cursor = r.body.nextCursor
  }
  throw new Error('Слишком длинный список людей')
}
const listed = await directory(C.cookie)
assert.ok(listed.includes(B.id) && listed.includes(A.id) && !listed.includes(C.id)); ok('пустой поиск показывает всех, кроме себя')
const found = await api(`/social/people?tab=search&q=${B.handle}`, 'GET', undefined, C.cookie)
assert.equal(found.body.users.length, 1); ok('поиск по нику находит')
await api('/account/privacy', 'PATCH', { searchable: false }, B.cookie)
const hidden = await api(`/social/people?tab=search&q=${B.handle}`, 'GET', undefined, C.cookie)
assert.equal(hidden.body.users.length, 0); ok('скрытый из поиска не находится')
assert.ok(!(await directory(C.cookie)).includes(B.id)); ok('скрытый из поиска не попадает в общий список')
const st = await api('/account/settings', 'GET', undefined, B.cookie)
assert.equal(st.body.searchable, false); await api('/account/privacy', 'PATCH', { searchable: true }, B.cookie); ok('настройка поиска сохраняется')

// Accept → event for the requester.
await api(`/social/friends/${A.id}/accept`, 'POST', {}, B.cookie)
let na = await api('/social/notifications', 'GET', undefined, A.cookie)
assert.ok(na.body.events.some(e => e.kind === 'friend' && e.person.id === B.id && !e.seen)); ok('отправителю заявки приходит «теперь вы друзья»')
await api('/social/notifications/seen', 'POST', { scope: 'friends' }, A.cookie)
na = await api('/social/notifications', 'GET', undefined, A.cookie)
assert.ok(na.body.events.every(e => e.seen)); ok('событие отмечается просмотренным')

// C becomes a friend too; recommend to two friends at once.
await api(`/social/friends/${C.id}`, 'POST', {}, A.cookie); await api(`/social/friends/${A.id}/accept`, 'POST', {}, C.cookie)
const id = randomUUID()
await api('/entries', 'POST', { id, type: 'film', title: 'Сталкер', status: 'done', rating: 10, review: 'Шедевр', date: '2026-12-01', month: '2026-12', director: 'Тарковский', reviewVisibility: 'friends' }, A.cookie)
const rec = await api('/social/recommendations', 'POST', { recipientIds: [B.id, C.id], entryId: id, note: 'Посмотри!' }, A.cookie)
assert.equal(rec.status, 201); assert.equal(rec.body.sent.length, 2); ok('совет нескольким друзьям сразу')
const dup = await api('/social/recommendations', 'POST', { recipientIds: [B.id], entryId: id }, A.cookie)
assert.equal(dup.status, 409); console.log('  повтор, пока ждёт ответа:', dup.body.message)

// Recipient sees sender's rating and can open the entry (with friends-only review).
const inc = await api('/social/recommendations', 'GET', undefined, B.cookie)
assert.deepEqual(inc.body.incoming[0].senderEntry, { id, rating: 10 }); ok('получатель видит оценку отправителя')
const link = await api(`/social/entries/${id}`, 'GET', undefined, B.cookie)
assert.equal(link.body.entry.review, 'Шедевр'); ok('получатель открывает запись с рецензией для друзей')

// B accepts, C declines → statuses and event for the sender.
await api(`/social/recommendations/${inc.body.incoming[0].id}/accept`, 'POST', undefined, B.cookie)
const incC = await api('/social/recommendations', 'GET', undefined, C.cookie)
await api(`/social/recommendations/${incC.body.incoming[0].id}`, 'DELETE', undefined, C.cookie)
let sent = await api('/social/recommendations', 'GET', undefined, A.cookie)
const status = Object.fromEntries(sent.body.sent.map(s => [s.person.id, s.status]))
assert.equal(status[B.id], 'accepted'); assert.equal(status[C.id], 'declined'); ok('отправитель видит статусы: принято / отклонено')
na = await api('/social/notifications', 'GET', undefined, A.cookie)
assert.ok(na.body.events.some(e => e.kind === 'recommendation' && e.person.id === B.id && !e.seen)); ok('событие «совет принят»')

// Resend after decline works; accepted cannot be resent.
const again = await api('/social/recommendations', 'POST', { recipientIds: [C.id], entryId: id, note: 'Ещё раз' }, A.cookie)
assert.equal(again.status, 201); ok('после отказа можно отправить снова')
const incC2 = await api('/social/recommendations', 'GET', undefined, C.cookie)
assert.equal(incC2.body.incoming.length, 1); ok('повторный совет снова во входящих')
const acc = await api('/social/recommendations', 'POST', { recipientIds: [B.id], entryId: id }, A.cookie)
assert.equal(acc.status, 409); console.log('  повтор после принятия:', acc.body.message)

// Source survives in the recipient's entry and after completion.
const bEntries = await api('/entries?status=plan', 'GET', undefined, B.cookie)
const planB = (bEntries.body.entries ?? bEntries.body.items ?? bEntries.body).find?.(e => e.title === 'Сталкер')
assert.equal(planB?.source?.kind, 'recommendation'); ok(`в плане получателя источник: ${planB.source.name}`)

// Companion invitation via the plan-completion prompt (PUT companions after completion).
const pid = randomUUID()
await api('/entries', 'POST', { id: pid, type: 'film', title: 'Гамлет', status: 'plan', rating: null, month: null, review: '' }, A.cookie)
await api(`/social/entries/${pid}/companions`, 'PUT', { companions: [{ userId: B.id }] }, A.cookie)
const plan = (await api(`/entries/${pid}`, 'GET', undefined, A.cookie)).body
const done = await api(`/entries/${pid}`, 'PUT', { id: pid, type: 'film', title: 'Гамлет', status: 'done', rating: 8, review: '', date: '2026-12-10', month: '2026-12' }, A.cookie)
assert.equal(done.status, 200, JSON.stringify(done.body))
const inv = await api(`/social/entries/${pid}/companions`, 'PUT', { companions: plan.companions }, A.cookie)
assert.equal(inv.body.invitationsSent, 1); ok('после завершения плана приглашение уходит отмеченному другу')

// A finished plan becomes a new event for the adviser, with the friend's current rating.
await api('/social/notifications/seen', 'POST', { scope: 'sent' }, A.cookie)
const film = { type: 'film', title: 'Сталкер', director: 'Тарковский', review: '', date: '2026-12-12', month: '2026-12' }
const doneB = await api(`/entries/${planB.id}`, 'PUT', { ...film, id: planB.id, status: 'done', rating: 9 }, B.cookie)
assert.equal(doneB.status, 200, JSON.stringify(doneB.body))
const sentTo = async (person, entryId) => (await api('/social/recommendations', 'GET', undefined, A.cookie)).body.sent.find(s => s.person.id === person.id && s.entryId === entryId)
let answer = await sentTo(B, id)
assert.deepEqual([answer.status, answer.rating, answer.seen], ['completed', 9, false]); ok('завершённый план: «теперь во впечатлениях» с оценкой, новое событие')
await api('/social/notifications/seen', 'POST', { scope: 'sent' }, A.cookie)
await api(`/entries/${planB.id}`, 'PUT', { ...film, id: planB.id, status: 'done', rating: 7 }, B.cookie)
answer = await sentTo(B, id)
assert.deepEqual([answer.rating, answer.seen], [7, true]); ok('правка оценки видна, но не шумит новым событием')

// «Уже знакомо»: without an impression the form is required, future dates are refused.
const incomingC = async () => (await api('/social/recommendations', 'GET', undefined, C.cookie)).body.incoming[0]
let adviceC = await incomingC()
assert.equal(adviceC.ownStatus, null)
const known = body => api(`/social/recommendations/${adviceC.id}/known`, 'POST', body, C.cookie)
assert.equal((await known({})).status, 400)
assert.equal((await known({ ...film, rating: 6, date: '2099-01-01', month: '2099-01' })).status, 400)
assert.equal((await api(`/social/recommendations/${adviceC.id}/known`, 'POST', { ...film, rating: 6 }, B.cookie)).status, 404)
const knownC = await known({ ...film, rating: 6 })
assert.equal(knownC.status, 201, JSON.stringify(knownC.body))
answer = await sentTo(C, id)
assert.deepEqual([answer.status, answer.rating, answer.seen], ['known', 6, false]); ok('«уже знакомо» сохраняет впечатление и сообщает другу')
assert.equal((await api(`/entries/${knownC.body.id}`, 'GET', undefined, C.cookie)).body.source, undefined); ok('знакомая запись не помечена «по совету»')

// With an impression already saved one click is enough; a matching plan becomes the impression.
for (const [title, status] of [['Зеркало', 'done'], ['Солярис', 'plan']]) {
  const own = randomUUID(), advised = randomUUID()
  const work = { type: 'film', title, director: 'Тарковский', review: '' }
  const finished = { status: 'done', date: '2026-12-01', month: '2026-12' }
  await api('/entries', 'POST', { ...work, id: advised, ...finished, rating: 10 }, A.cookie)
  await api('/entries', 'POST', { ...work, id: own, ...(status === 'done' ? { ...finished, rating: 5 } : { status, rating: null, month: null }) }, C.cookie)
  await api('/social/recommendations', 'POST', { recipientIds: [C.id], entryId: advised }, A.cookie)
  adviceC = await incomingC()
  assert.equal(adviceC.ownStatus, status)
  const result = await known(status === 'done' ? {} : { ...work, ...finished, rating: 5 })
  assert.equal(result.status, 201, JSON.stringify(result.body)); assert.equal(result.body.id, own)
  answer = await sentTo(C, advised)
  assert.deepEqual([answer.status, answer.rating], ['known', 5])
}
ok('своё впечатление отвечает сразу, свой план превращается во впечатление без дубля')

// Unfriend → pending advice becomes "unfriended".
const id2 = randomUUID()
await api('/entries', 'POST', { id: id2, type: 'book', title: 'Пикник', status: 'done', rating: 9, review: '', date: '2026-12-02', month: '2026-12', author: 'Стругацкие' }, A.cookie)
await api('/social/recommendations', 'POST', { recipientIds: [C.id], entryId: id2 }, A.cookie)
await api(`/social/friends/${A.id}`, 'DELETE', undefined, C.cookie)
sent = await api('/social/recommendations', 'GET', undefined, A.cookie)
assert.equal(sent.body.sent.find(s => s.entryId === id2).status, 'unfriended'); ok('после удаления из друзей статус «вы больше не друзья»')

// Self-service deletion: wrong password refused, right one deletes; B keeps the plan with "deleted" source.
const wrong = await api('/auth/account', 'DELETE', { password: 'nope-nope' }, A.cookie)
assert.equal(wrong.status, 401); ok('удаление с неверным паролем отклонено')
const del = await api('/auth/account', 'DELETE', { password: A.password }, A.cookie)
assert.equal(del.status, 204); ok('аккаунт удалён')
assert.equal((await api('/auth/me', 'GET', undefined, A.cookie)).status, 401); ok('сессия удалённого аккаунта закрыта')
const planAfter = (await api(`/entries/${planB.id}`, 'GET', undefined, B.cookie)).body
assert.equal(planAfter?.source?.kind, 'recommendation'); assert.equal(planAfter.source.userId, null); ok('у друга запись осталась с пометкой «по совету», без ссылки на профиль')
console.log('PASS social notifications: requests, events, statuses, resend, sender rating, search privacy, plan invitations, self-service deletion')
} finally {
  for (const account of created) await api('/auth/account', 'DELETE', { password: account.password }, account.cookie).catch(() => {})
}
