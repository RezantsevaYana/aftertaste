import {
  adminQuery,
  categoryChanges,
  userDeletion,
} from './admin-validation.js';

describe('Admin input boundaries', () => {
  it('limits list size and rejects malformed paging and repeated query values', () => {
    expect(adminQuery({ q: ' Анна ', page: '2' })).toMatchObject({
      q: 'Анна',
      page: 2,
      take: 20,
      skip: 20,
    });
    for (const raw of [
      { page: '0' },
      { page: '10001' },
      { page: ['1'] },
      { q: ['one', 'two'] },
      { q: 'x'.repeat(201) },
    ])
      expect(() => adminQuery(raw)).toThrow();
  });
  it('requires an explicit owner request and confirmation email before deletion', () => {
    expect(
      userDeletion({
        confirmEmail: ' USER@example.test ',
        userRequestConfirmed: true,
      }),
    ).toEqual({ confirmEmail: 'user@example.test' });
    for (const body of [
      null,
      [],
      {},
      { confirmEmail: 'user@example.test' },
      { confirmEmail: '', userRequestConfirmed: true },
      { confirmEmail: 'user@example.test', userRequestConfirmed: 'true' },
    ])
      expect(() => userDeletion(body)).toThrow();
  });
  it('whitelists category fields and requires a version for concurrent editing', () => {
    const valid = {
      name: ' Книги ',
      icon: 'lucide:book-open',
      sortOrder: 10,
      defaultEnabled: true,
      updatedAt: '2026-12-01T12:00:00.000Z',
      key: 'hijacked',
      role: 'admin',
    };
    expect(categoryChanges(valid).data).toEqual({
      name: 'Книги',
      icon: 'lucide:book-open',
      sortOrder: 10,
      defaultEnabled: true,
    });
    for (const invalid of [
      { name: '' },
      { name: 'x\n' },
      { icon: '<svg>' },
      { sortOrder: -1 },
      { sortOrder: 0.1 },
      { defaultEnabled: 'true' },
      { updatedAt: undefined },
    ])
      expect(() => categoryChanges({ ...valid, ...invalid })).toThrow();
  });
});
