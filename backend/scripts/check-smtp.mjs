// Checks connection/TLS/authentication only. Never sends a message or prints credentials.
import { loadEnvFile } from 'node:process';
import { fileURLToPath } from 'node:url';
import nodemailer from 'nodemailer';
import {
  readSmtpConfig,
  SmtpConfigurationError,
} from '../dist/auth/smtp-config.js';

try {
  loadEnvFile(fileURLToPath(new URL('../../.env', import.meta.url)));
} catch (error) {
  if (error.code !== 'ENOENT') {
    console.error(
      'Не удалось прочитать локальный .env. Проверь синтаксис файла.',
    );
    process.exit(1);
  }
}
let transport;
try {
  const config = readSmtpConfig();
  transport = nodemailer.createTransport(config.options);
  await transport.verify();
  console.log(
    config.local
      ? 'Локальный SMTP-приёмник доступен. Доставка во внешнюю почту не проверена.'
      : 'SMTP-соединение, TLS и авторизация проверены. Письма не отправлялись.',
  );
} catch (error) {
  if (error instanceof SmtpConfigurationError) console.error(error.message);
  else {
    const messages = {
      EAUTH:
        'SMTP отклонил вход. Проверь полный адрес ящика и пароль приложения.',
      EDNS: 'Не удалось найти SMTP-сервер. Проверь адрес и доступ к сети.',
      ENOTFOUND: 'Не удалось найти SMTP-сервер. Проверь адрес и доступ к сети.',
      ETIMEDOUT:
        'SMTP-сервер не ответил вовремя. Проверь сеть и разрешённые порты.',
      ESOCKET:
        'Не удалось установить безопасное соединение с SMTP-сервером. Проверь порт и TLS.',
      ETLS: 'Не удалось согласовать TLS с SMTP-сервером. Проверка сертификатов остаётся включённой.',
    };
    console.error(
      messages[error.code] ??
        'Не удалось проверить SMTP. Проверь настройки и доступ к серверу.',
    );
  }
  process.exitCode = 1;
} finally {
  transport?.close();
}
