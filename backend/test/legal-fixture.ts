import { registrationDocuments } from '../src/legal/documents.js';
export const signupConsents = () =>
  Object.fromEntries(
    registrationDocuments().map((document) => [
      document.key,
      { accepted: true, version: document.version, hash: document.hash },
    ]),
  );
