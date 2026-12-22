import { BadRequestException } from '@nestjs/common';

export function adminQuery(raw: Record<string, unknown>) {
  const text = (key: string, fallback = '') => {
    if (raw[key] === undefined) return fallback;
    if (typeof raw[key] !== 'string')
      throw new BadRequestException('Некорректные параметры списка');
    return raw[key] as string;
  };
  const q = text('q').trim();
  const pageText = text('page', '1');
  if (
    q.length > 200 ||
    !/^\d{1,5}$/.test(pageText) ||
    Number(pageText) < 1 ||
    Number(pageText) > 10000
  )
    throw new BadRequestException('Некорректные параметры списка');
  return {
    q,
    page: Number(pageText),
    take: 20,
    skip: (Number(pageText) - 1) * 20,
    text,
  };
}
export function categoryChanges(body: unknown) {
  if (!body || typeof body !== 'object' || Array.isArray(body))
    throw new BadRequestException('Укажи настройки категории');
  const value = body as Record<string, unknown>;
  if (
    typeof value.name !== 'string' ||
    !value.name.trim() ||
    value.name.trim().length > 60 ||
    Array.from(value.name).some(
      (character) =>
        character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127,
    ) ||
    typeof value.icon !== 'string' ||
    !/^lucide:[a-z0-9-]{1,60}$/.test(value.icon) ||
    typeof value.defaultEnabled !== 'boolean' ||
    !Number.isInteger(value.sortOrder) ||
    Number(value.sortOrder) < 0 ||
    Number(value.sortOrder) > 10000 ||
    typeof value.updatedAt !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T/.test(value.updatedAt) ||
    Number.isNaN(Date.parse(value.updatedAt))
  )
    throw new BadRequestException(
      'Проверь название, иконку и порядок категории',
    );
  return {
    data: {
      name: value.name.trim(),
      icon: value.icon,
      defaultEnabled: value.defaultEnabled,
      sortOrder: value.sortOrder as number,
    },
    updatedAt: new Date(value.updatedAt),
  };
}

export function feedbackResolution(body: unknown) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || typeof (body as Record<string, unknown>).resolved !== 'boolean')
    throw new BadRequestException('Укажи, сделано ли сообщение');
  return { resolved: (body as { resolved: boolean }).resolved };
}
export function userDeletion(body: unknown) {
  if (!body || typeof body !== 'object' || Array.isArray(body))
    throw new BadRequestException('Подтверди удаление аккаунта');
  const value = body as Record<string, unknown>;
  if (
    typeof value.confirmEmail !== 'string' ||
    value.confirmEmail.length > 254 ||
    !value.confirmEmail.trim() ||
    value.userRequestConfirmed !== true
  )
    throw new BadRequestException(
      'Введи email и подтверди обращение владельца',
    );
  return { confirmEmail: value.confirmEmail.trim().toLowerCase() };
}
