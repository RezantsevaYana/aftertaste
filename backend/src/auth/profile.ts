import { readImageData } from '../media/image-data.js';
import { BadRequestException } from '@nestjs/common';

function name(value: unknown, label: string): string {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 100 || value.split('').some((character) => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127)) {
    throw new BadRequestException(`${label}: укажи от 1 до 100 символов`);
  }
  return value.trim();
}

export function validateAvatar(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || !readImageData(value)) throw new BadRequestException('Аватар должен быть JPG, PNG или WebP до 2 МБ');
  return value;
}

export function validateProfile(body: unknown) {
  if (!body || typeof body !== 'object') throw new BadRequestException('Укажи имя и фамилию');
  const profile = body as Record<string, unknown>;
  return { firstName: name(profile.firstName, 'Имя'), lastName: name(profile.lastName, 'Фамилия'), avatar: validateAvatar(profile.avatar) };
}
