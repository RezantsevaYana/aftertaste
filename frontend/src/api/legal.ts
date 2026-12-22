import { apiRequest } from '@/api/http'
export type LegalKey = 'privacy' | 'consent' | 'terms' | 'cookies'
export interface LegalMetadata {
  key: LegalKey
  title: string
  version: string
  hash: string
  url: string
}
export interface LegalDocument extends LegalMetadata {
  /** Адрес для обращений из LEGAL_CONTACT_EMAIL; пустой, если не задан. */
  contactEmail: string
  text: string
  sections: { title: string; paragraphs: string[] }[]
}
export type Consents = Partial<
  Record<LegalKey, { accepted: boolean; version: string; hash: string }>
>
export const loadLegalDocuments = () =>
  apiRequest<{ documents: LegalMetadata[] }>('/legal')
export const loadLegalDocument = (key: LegalKey) =>
  apiRequest<LegalDocument>(`/legal/${key}`)
/** Подтвердил ли аккаунт текущие редакции условий и согласия. */
export const loadLegalAcceptance = () =>
  apiRequest<{ accepted: boolean }>('/legal/acceptance')
export const acceptLegal = (consents: Consents) =>
  apiRequest<{ accepted: true }>('/legal/acceptance', { method: 'POST', body: JSON.stringify({ consents }) })
export function legalPayload(
  documents: LegalMetadata[],
  terms: boolean,
  consent: boolean,
): Consents {
  return Object.fromEntries(
    documents
      .filter((document) => ['terms', 'consent'].includes(document.key))
      .map((document) => [
        document.key,
        {
          accepted: document.key === 'terms' ? terms : consent,
          version: document.version,
          hash: document.hash,
        },
      ]),
  )
}
