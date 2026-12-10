import { readSmtpConfig } from './smtp-config.js';

const yandex = {
  SMTP_HOST: 'smtp.yandex.ru',
  SMTP_PORT: '465',
  SMTP_USER: 'sender@yandex.ru',
  SMTP_PASSWORD: 'test-app-password',
  SMTP_FROM: 'Aftertaste <sender@yandex.ru>',
  SMTP_SECURE: 'true',
  SMTP_REQUIRE_TLS: 'true',
};

describe('SMTP configuration', () => {
  it('uses the selected authenticated sender and TLS without enabling protocol logs', () => {
    const config = readSmtpConfig(yandex);
    expect(config.from).toBe(yandex.SMTP_FROM);
    expect(config.options).toMatchObject({
      host: 'smtp.yandex.ru',
      port: 465,
      secure: true,
      auth: { user: yandex.SMTP_USER, pass: yandex.SMTP_PASSWORD },
      logger: false,
      debug: false,
      disableFileAccess: true,
      disableUrlAccess: true,
    });
  });
  it('allows required STARTTLS on port 587', () => {
    expect(
      readSmtpConfig({ ...yandex, SMTP_PORT: '587', SMTP_SECURE: 'false' })
        .options,
    ).toMatchObject({ secure: false, requireTLS: true });
  });
  it.each([
    { SMTP_HOST: '' },
    { SMTP_HOST: 'https://smtp.yandex.ru' },
    { SMTP_PORT: 'invalid' },
    { SMTP_PORT: '0' },
    { SMTP_PORT: '65536' },
    { SMTP_USER: '' },
    { SMTP_PASSWORD: '' },
    { SMTP_PASSWORD: '   ' },
    { SMTP_FROM: '' },
    { SMTP_FROM: 'sender@yandex.ru\r\nBcc: other@example.invalid' },
    { SMTP_SECURE: 'false' },
    { SMTP_SECURE: 'yes' },
    { SMTP_PORT: '587', SMTP_SECURE: 'false', SMTP_REQUIRE_TLS: 'false' },
  ])('rejects incomplete or insecure settings: %j', (patch) => {
    expect(() => readSmtpConfig({ ...yandex, ...patch })).toThrow();
  });
  it('keeps Mailpit available only when explicitly configured for local development', () => {
    const config = readSmtpConfig({
      SMTP_HOST: 'mailpit',
      SMTP_PORT: '1025',
      SMTP_FROM: 'Aftertaste <sender@aftertaste.local>',
      SMTP_SECURE: 'false',
      SMTP_REQUIRE_TLS: 'false',
    });
    expect(config.local).toBe(true);
    expect(config.options.auth).toBeUndefined();
  });
});
