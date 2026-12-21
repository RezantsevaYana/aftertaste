import { BadRequestException } from '@nestjs/common';
import { assertImageData } from '../media/image-data.js';

export const MAX_FEEDBACK_TEXT = 4000;
export const MAX_FEEDBACK_PHOTOS = 3;
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function readFeedback(body: unknown) {
  if (!body || typeof body !== 'object' || Array.isArray(body))
    throw new BadRequestException('Некорректное сообщение');
  const { id, kind, text, photos = [] } = body as Record<string, unknown>;
  if (typeof id !== 'string' || !UUID.test(id))
    throw new BadRequestException('Некорректное сообщение');
  if (kind !== 'bug' && kind !== 'idea')
    throw new BadRequestException('Выбери, это баг или идея');
  if (
    typeof text !== 'string' ||
    !text.trim() ||
    text.trim().length > MAX_FEEDBACK_TEXT ||
    text.includes('\0')
  )
    throw new BadRequestException(
      `Напиши сообщение, до ${MAX_FEEDBACK_TEXT} символов`,
    );
  if (!Array.isArray(photos) || photos.length > MAX_FEEDBACK_PHOTOS)
    throw new BadRequestException(
      `Можно приложить до ${MAX_FEEDBACK_PHOTOS} скриншотов`,
    );
  // Decode sequentially to bound the memory needed for one request.
  for (const photo of photos) await assertImageData(photo as string);
  return {
    id: id.toLowerCase(),
    kind: kind as 'bug' | 'idea',
    text: text.trim(),
    photos: photos as string[],
  };
}
