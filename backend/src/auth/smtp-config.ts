import { isIP } from 'node:net';

export class SmtpConfigurationError extends Error {}

function flag(value: string | undefined, fallback: boolean, name: string) {
  if (value === undefined || value === '') return fallback;
  if (value !== 'true' && value !== 'false')
    throw new SmtpConfigurationError(`${name}: укажи true или false.`);
  return value === 'true';
}

export function readSmtpConfig(env: NodeJS.ProcessEnv = process.env) {
  const host = env.SMTP_HOST?.trim() ?? '';
  const from = env.SMTP_FROM?.trim() ?? '';
  const user = env.SMTP_USER?.trim() ?? '';
  const pass = env.SMTP_PASSWORD ?? '';
  const portText = env.SMTP_PORT?.trim() || '465';
  if (!host || (!isIP(host) && !/^[a-z0-9][a-z0-9.-]*$/i.test(host)))
    throw new SmtpConfigurationError(
      'Укажи SMTP_HOST — адрес SMTP-сервера без протокола и порта.',
    );
  if (
    !/^\d{1,5}$/.test(portText) ||
    Number(portText) < 1 ||
    Number(portText) > 65535
  )
    throw new SmtpConfigurationError('SMTP_PORT: укажи корректный порт.');
  if (!from || !from.includes('@') || /[\r\n]/.test(from))
    throw new SmtpConfigurationError('Укажи SMTP_FROM — адрес отправителя.');
  const port = Number(portText);
  const local = ['mailpit', 'localhost', '127.0.0.1', '::1'].includes(
    host.toLowerCase(),
  );
  const secure = flag(env.SMTP_SECURE, port === 465, 'SMTP_SECURE');
  const requireTLS = flag(env.SMTP_REQUIRE_TLS, !local, 'SMTP_REQUIRE_TLS');
  if (port === 465 && !secure)
    throw new SmtpConfigurationError('Для порта 465 нужен SMTP_SECURE=true.');
  if (!local && !secure && !requireTLS)
    throw new SmtpConfigurationError(
      'Для внешнего SMTP нужен TLS: SMTP_SECURE=true или SMTP_REQUIRE_TLS=true.',
    );
  if ((!local || user || pass) && (!user || !pass.trim()))
    throw new SmtpConfigurationError(
      'Заполни SMTP_USER и SMTP_PASSWORD — пароль приложения почтового ящика.',
    );
  return {
    from,
    local,
    options: {
      host,
      port,
      secure,
      requireTLS,
      ...(user ? { auth: { user, pass } } : {}),
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
      disableFileAccess: true,
      disableUrlAccess: true,
      logger: false as const,
      debug: false,
    },
  };
}
