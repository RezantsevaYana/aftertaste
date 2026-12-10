import { createHash } from 'node:crypto';
import {
  legalDocuments,
  registrationDocuments,
  validateLegalAcceptance,
} from './documents.js';
const accepted = () => ({
  consents: Object.fromEntries(
    registrationDocuments().map((document) => [
      document.key,
      { accepted: true, version: document.version, hash: document.hash },
    ]),
  ),
});
describe('Separate, versioned legal confirmations', () => {
  it('requires both explicit flags, rejects stale text and snapshots the server document', () => {
    for (const body of [
      null,
      {},
      { consents: {} },
      {
        consents: {
          ...accepted().consents,
          consent: { ...accepted().consents.consent, accepted: false },
        },
      },
    ])
      expect(() => validateLegalAcceptance(body)).toThrow();
    expect(() =>
      validateLegalAcceptance({
        consents: {
          ...accepted().consents,
          consent: { accepted: true, version: 'old', hash: 'forged' },
        },
      }),
    ).toThrow('Документы обновились');
    const result = validateLegalAcceptance({
      ...accepted(),
      acceptedAt: '1900-01-01',
      documentText: 'forged',
    });
    expect(result).toHaveLength(2);
    expect(
      result.find((row) => row.documentKey === 'consent')?.documentText,
    ).toContain('владельцу сервиса Aftertaste');
    expect(result.every((row) => row.documentText !== 'forged')).toBe(true);
  });
  it('hashes the exact published text and keeps cookie information separate', () => {
    for (const document of legalDocuments)
      expect(document.hash).toBe(
        createHash('sha256').update(document.text).digest('hex'),
      );
    expect(
      registrationDocuments()
        .map((document) => document.key)
        .sort(),
    ).toEqual(['consent', 'terms']);
    expect(
      legalDocuments.find((document) => document.key === 'cookies')?.text,
    ).toContain('aftertaste_session');
  });
});
