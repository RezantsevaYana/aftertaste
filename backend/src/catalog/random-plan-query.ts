import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

// Theatre stores an enum, while books, screen works and music store genre text.
const theatreLabels = { theatre: 'Постановка', opera: 'Опера', ballet: 'Балет', musical: 'Мюзикл', other: 'Другое' };
export const randomGenreExpression = Prisma.sql`CASE WHEN e.type::text = 'theatre' THEN CASE e."theatreGenre"::text ${Prisma.join(Object.entries(theatreLabels).map(([key, label]) => Prisma.sql`WHEN ${key} THEN ${label}`), ' ')} END ELSE NULLIF(btrim(e.genre), '') END`;

export function parseRandomGenres(raw: unknown): string[] {
  if (raw === undefined) return [];
  const values = Array.isArray(raw) ? raw : [raw];
  if (values.length > 30 || values.some(value => typeof value !== 'string' || !value.trim() || value.length > 200)) {
    throw new BadRequestException('Выбери не больше 30 жанров');
  }
  return [...new Set((values as string[]).map(value => value.trim().toLocaleLowerCase('ru')))];
}
export function randomGenreWhere(genres: string[]) {
  return genres.length ? Prisma.sql`AND lower(${randomGenreExpression}) IN (${Prisma.join(genres)})` : Prisma.empty;
}
