// Local integration only. Every account and row created here is removed in finally.
import sharp from 'sharp';
import { gzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import { randomUUID, randomBytes, createHash } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
const db = new PrismaClient(),
  users = [],
  base = process.env.SECURITY_TEST_URL || 'http://127.0.0.1:3000/api';
assert(
  ['127.0.0.1', 'localhost', '::1'].includes(new URL(base).hostname),
  'Local deployment only',
);
// Synthetic forwarded IP isolates this direct-backend test from real users and other runs.
const testIp = '2001:db8:' + randomBytes(2).toString('hex') + '::2';
const header = {
  'Content-Type': 'application/json',
  'X-Aftertaste-Request': '1',
  'X-Forwarded-For': testIp,
};
async function request(
  path,
  { method = 'GET', user, body, headers = {} } = {},
) {
  const res = await fetch(base + path, {
    method,
    headers: {
      ...header,
      ...(user ? { Cookie: user.cookie } : {}),
      ...headers,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { status: res.status, data, headers: res.headers };
}
try {
  const metadata = (await request('/legal')).data;
  const consents = Object.fromEntries(
    metadata.documents
      .filter((d) => ['terms', 'consent'].includes(d.key))
      .map((d) => [
        d.key,
        { accepted: true, version: d.version, hash: d.hash },
      ]),
  );
  async function signup() {
    const suffix = randomUUID().replaceAll('-', ''),
      email = `audit-${suffix}@security-audit.invalid`,
      password = randomBytes(24).toString('hex');
    const res = await request('/auth/register', {
      method: 'POST',
      body: {
        email,
        password,
        handle: 'audit-' + suffix,
        firstName: 'Security',
        lastName: 'Audit',
        consents,
        role: 'admin',
      },
    });
    assert.equal(res.status, 201);
    const user = {
      ...res.data,
      email,
      password,
      cookie: res.headers.get('set-cookie').split(';')[0],
    };
    users.push(user);
    return user;
  }
  const a = await signup(),
    b = await signup();
  assert.equal(
    (await request('/admin/me', { user: a })).status,
    403,
    'Role injection accepted',
  );
  assert.equal((await request('/entries')).status, 401);
  const cookies = (
    await request('/auth/login', {
      method: 'POST',
      body: { email: a.email, password: a.password },
    })
  ).headers.get('set-cookie');
  assert(cookies.includes('HttpOnly') && cookies.includes('SameSite=Lax'));
  const aSecond = { cookie: cookies.split(';')[0] };
  const png =
    'data:image/png;base64,' +
    (
      await sharp({
        create: { width: 2, height: 2, channels: 3, background: '#ffffff' },
      })
        .png()
        .toBuffer()
    ).toString('base64');
  const draft = {
    id: randomUUID(),
    type: 'book',
    title: 'SECURITY_AUDIT_TEMP',
    status: 'done',
    rating: 8,
    review: 'PRIVATE_AUDIT_REVIEW',
    month: '2026-12',
    photos: [png],
  };
  for (const patch of [
    { photo: 'https://security-audit.invalid/probe.png' },
    { photos: ['data:text/html;base64,PGgxPk9LPC9oMT4='] },
    { photos: Array(7).fill(png) },
    { photos: ['data:image/png;base64,iVBORw0KGgo='] },
  ]) {
    assert.equal(
      (
        await request('/entries', {
          method: 'POST',
          user: a,
          body: { ...draft, ...patch, id: randomUUID() },
        })
      ).status,
      400,
      'Unsafe image accepted',
    );
  }
  assert.equal(
    (
      await request('/entries/import', {
        method: 'POST',
        user: b,
        body: Array(101).fill(draft),
      })
    ).status,
    400,
    'Unbounded import',
  );
  assert.equal(
    (
      await request('/entries/import', {
        method: 'POST',
        user: b,
        body: [
          { ...draft, photos: ['https://security-audit.invalid/photo.png'] },
        ],
      })
    ).status,
    400,
    'Unsafe import image',
  );
  const compressed = await fetch(base + '/auth/login', {
    method: 'POST',
    headers: { ...header, 'Content-Encoding': 'gzip' },
    body: gzipSync(Buffer.from('{}')),
  });
  assert.equal(compressed.status, 415);
  const recovery = [];
  for (const email of [
    a.email,
    'unknown-' + randomUUID() + '@security-audit.invalid',
  ])
    recovery.push(
      await request('/auth/password-reset/request', {
        method: 'POST',
        body: { email },
      }),
    );
  assert.equal(recovery[0].status, 202);
  assert.equal(recovery[1].status, 202);
  assert.deepEqual(recovery[0].data, recovery[1].data);
  for (let i = 0; i < 30; i++) {
    if (await db.passwordReset.count({ where: { userId: a.id } })) break;
    await new Promise((r) => setTimeout(r, 50));
  }
  assert.equal(
    (
      await request('/auth/profile', {
        method: 'PATCH',
        user: a,
        body: { firstName: 'Security', lastName: 'Audit', avatar: png },
      })
    ).status,
    200,
    'Valid avatar rejected',
  );
  assert.equal(
    (
      await request('/auth/profile', {
        method: 'PATCH',
        user: a,
        body: {
          firstName: 'Security',
          lastName: 'Audit',
          avatar: 'data:image/png;base64,iVBORw0KGgo=',
        },
      })
    ).status,
    400,
    'Corrupt avatar accepted',
  );
  const created = await request('/entries', {
    method: 'POST',
    user: a,
    body: { ...draft, userId: b.id },
  });
  assert.equal(created.status, 201);
  const row = await db.entry.findUniqueOrThrow({ where: { id: draft.id } });
  assert.equal(row.userId, a.id, 'Owner injection');
  assert.equal(
    (await request('/entries/' + draft.id, { user: b })).status,
    404,
  );
  assert.equal(
    (
      await request('/entries/' + draft.id, {
        method: 'PUT',
        user: b,
        body: { ...draft, title: 'NOT_ALLOWED' },
      })
    ).status,
    404,
  );
  assert.equal(
    (await request('/entries/' + draft.id, { method: 'DELETE', user: b }))
      .status,
    404,
  );
  assert.equal(
    (
      await request('/entries/' + draft.id, {
        method: 'PUT',
        user: a,
        body: { ...draft, photos: ['https://security-audit.invalid/unsafe'] },
      })
    ).status,
    400,
    'Unsafe update image',
  );
  const own = await request('/entries?status=done', { user: a });
  assert.equal(own.headers.get('cache-control'), 'no-store');
  assert(
    !JSON.stringify(
      (await request('/entries?status=done', { user: b })).data,
    ).includes('PRIVATE_AUDIT_REVIEW'),
  );
  const profile = await request('/social/people/' + a.id, { user: b });
  assert.equal(profile.status, 200);
  assert(!JSON.stringify(profile.data).includes('PRIVATE_AUDIT_REVIEW'));
  assert(!JSON.stringify(profile.data).includes(a.email));
  assert(
    !JSON.stringify(profile.data).includes('security-audit.invalid/probe'),
  );
  const linked = await request('/social/entries/' + draft.id, { user: b });
  assert.equal(linked.status, 200);
  assert.equal(linked.data.entry.review, '');
  assert(!('photos' in linked.data.entry));
  await request('/social/friends/' + b.id, { method: 'POST', user: a });
  await request('/social/friends/' + a.id + '/accept', {
    method: 'POST',
    user: b,
  });
  assert.equal(
    (
      await request('/social/entries/' + draft.id + '/companions', {
        method: 'PUT',
        user: a,
        body: { companions: [{ userId: b.id, name: 'ignored' }] },
      })
    ).status,
    200,
  );
  const invitations = (
    await request('/social/companion-invitations', { user: b })
  ).data;
  const invitation =
    invitations.find((item) => item.entryId === draft.id) || invitations[0];
  assert(invitation);
  const joint = {
    type: 'book',
    title: 'SECURITY_AUDIT_JOINT',
    rating: 7,
    review: '',
    month: '2026-12',
    photos: [png],
  };
  assert.equal(
    (
      await request(
        '/social/companion-invitations/' + invitation.id + '/accept',
        {
          method: 'POST',
          user: b,
          body: {
            ...joint,
            photos: ['https://security-audit.invalid/photo.png'],
          },
        },
      )
    ).status,
    400,
    'Unsafe joint image',
  );
  assert.equal(
    (
      await request(
        '/social/companion-invitations/' + invitation.id + '/accept',
        { method: 'POST', user: b, body: joint },
      )
    ).status,
    201,
    'Valid joint image rejected',
  );
  const plan = {
    id: randomUUID(),
    type: 'book',
    title: 'PRIVATE_AUDIT_PLAN',
    status: 'plan',
    rating: null,
    month: null,
    review: 'PRIVATE_NOTE',
  };
  assert.equal(
    (await request('/entries', { user: a, method: 'POST', body: plan })).status,
    201,
  );
  assert.equal(
    (await request('/social/entries/' + plan.id, { user: b })).status,
    404,
  );
  assert.equal(
    (
      await request('/social/entries/' + draft.id + '/companions', {
        method: 'PUT',
        user: b,
        body: { companions: [] },
      })
    ).status,
    404,
  );
  const csrf = await fetch(base + '/auth/password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: a.cookie },
    body: JSON.stringify({
      currentPassword: a.password,
      newPassword: 'unused-change',
    }),
  });
  assert.equal(csrf.status, 403);
  for (const path of ['/auth/login/', '/auth/LOGIN'])
    assert.equal(
      (
        await request(path, {
          method: 'POST',
          body: { email: a.email, password: 'x' },
        })
      ).status,
      400,
      'Variant route not accepted',
    );
  const newPassword = randomBytes(24).toString('hex');
  assert.equal(
    (
      await request('/auth/password', {
        method: 'POST',
        user: a,
        body: { currentPassword: a.password, newPassword },
      })
    ).status,
    204,
  );
  assert.equal((await request('/auth/me', { user: a })).status, 200);
  assert.equal((await request('/auth/me', { user: aSecond })).status, 401);
  const token = randomBytes(32).toString('hex');
  await db.passwordReset.create({
    data: {
      userId: a.id,
      tokenHash: createHash('sha256').update(token).digest('hex'),
      expiresAt: new Date(Date.now() + 300000),
    },
  });
  assert.equal(
    (
      await request('/auth/password-reset', {
        method: 'POST',
        body: { token, password: randomBytes(24).toString('hex') },
      })
    ).status,
    204,
  );
  assert.equal((await request('/auth/me', { user: a })).status, 401);
  assert.equal(
    (
      await request('/auth/password-reset', {
        method: 'POST',
        body: { token, password: 'unused-second-password' },
      })
    ).status,
    410,
  );
  const denied = await fetch(base + '/auth/me', {
    method: 'OPTIONS',
    headers: {
      Origin: 'https://security-audit.invalid',
      'Access-Control-Request-Method': 'GET',
      'Access-Control-Request-Headers': 'X-Aftertaste-Request',
    },
  });
  assert(!denied.headers.get('access-control-allow-origin'));
  const rateIp = '2001:db8:' + randomBytes(2).toString('hex') + '::1';
  for (let i = 0; i < 20; i++)
    assert.equal(
      (
        await request(i % 2 ? '/auth/LOGIN/' : '/auth/login', {
          method: 'POST',
          headers: { 'X-Forwarded-For': rateIp },
          body: { email: 'test@example.invalid', password: 'x' },
        })
      ).status,
      400,
    );
  for (const path of [
    '/auth/login',
    '/auth/login/',
    '/auth/LOGIN',
    '/auth/LOGIN/',
  ])
    assert.equal(
      (
        await request(path, {
          method: 'POST',
          headers: { 'X-Forwarded-For': rateIp },
          body: { email: 'test@example.invalid', password: 'x' },
        })
      ).status,
      429,
      'Rate bypass ' + path,
    );
  const alternate = await fetch(base.replace('/api', '/API') + '/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });
  assert.equal(alternate.status, 403, 'Direct backend CSRF bypass');
  console.log(
    'PASS isolated temporary accounts: auth/admin guards, role/owner injection, cross-user GET/PUT/DELETE, private review/photos/plans, companion ownership, HttpOnly/SameSite, API no-store, CSRF, CORS, password-change revocation, reset revokes all sessions and token cannot be reused.',
  );
  console.log(
    'PASS security fixes: real PNG creation/avatar/joint, remote/corrupt/oversized-list photos rejected on create/update/import/joint, bounded import, compressed JSON rejected, identical recovery responses.',
  );
} finally {
  const ids = users.map((u) => u.id);
  if (ids.length) {
    await db.entry.deleteMany({ where: { userId: { in: ids } } });
    await db.user.deleteMany({
      where: {
        id: { in: ids },
        email: { endsWith: '@security-audit.invalid' },
      },
    });
    console.log('Removed synthetic accounts and entries:', ids.length);
  }
  await db.$disconnect();
}
