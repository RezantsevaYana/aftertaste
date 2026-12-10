import { BadRequestException } from '@nestjs/common';
import sharp from 'sharp';

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
export const MAX_ENTRY_PHOTOS = 6;
const MAX_IMAGE_PIXELS = 40_000_000;
const MAX_DATA_URL_LENGTH = Math.ceil(MAX_IMAGE_BYTES / 3) * 4 + 30;

// Only the formats produced by our upload fields may reach storage or <img src>.
export function readImageData(value: unknown) {
  if (typeof value !== 'string' || value.length > MAX_DATA_URL_LENGTH)
    return null;
  const match =
    /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) return null;
  const format = match[1]!;
  const encoded = match[2]!;
  const data = Buffer.from(encoded, 'base64');
  if (
    !data.length ||
    data.length > MAX_IMAGE_BYTES ||
    data.toString('base64') !== encoded
  )
    return null;
  const signature =
    format === 'jpeg'
      ? data.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))
      : format === 'png'
        ? data
            .subarray(0, 8)
            .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
        : data.subarray(0, 4).toString() === 'RIFF' &&
          data.subarray(8, 12).toString() === 'WEBP';
  return signature ? { data, format } : null;
}

export async function assertImageData(value: string) {
  const image = readImageData(value);
  if (!image)
    throw new BadRequestException('Выбери JPG, PNG или WebP до 2 МБ.');
  try {
    const decoder = sharp(image.data, {
      limitInputPixels: MAX_IMAGE_PIXELS,
      failOn: 'warning',
    });
    const metadata = await decoder.metadata();
    if (
      metadata.format !== image.format ||
      !metadata.width ||
      !metadata.height ||
      (metadata.pages ?? 1) > 1
    )
      throw new Error('Unsupported image');
    // Decode the pixels too: a correct file signature alone does not make an image valid.
    await decoder.stats();
  } catch {
    throw new BadRequestException(
      'Не удалось прочитать изображение. Выбери статичное JPG, PNG или WebP до 40 Мп.',
    );
  }
}

export function entryImages(entry: { photo?: string; photos?: string[] }) {
  return [
    ...new Set([
      ...(entry.photos ?? []),
      ...(entry.photo ? [entry.photo] : []),
    ]),
  ];
}

export function validEntryImageFields(value: unknown): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const entry = value as Record<string, unknown>;
  if (entry.photo !== undefined && !readImageData(entry.photo)) return false;
  if (
    entry.photos !== undefined &&
    (!Array.isArray(entry.photos) ||
      entry.photos.length > MAX_ENTRY_PHOTOS ||
      !entry.photos.every((photo) => readImageData(photo) !== null))
  )
    return false;
  return (
    entryImages(entry as { photo?: string; photos?: string[] }).length <=
    MAX_ENTRY_PHOTOS
  );
}

export async function assertEntryImages(entry: unknown) {
  if (!validEntryImageFields(entry))
    throw new BadRequestException(
      `Выбери до ${MAX_ENTRY_PHOTOS} фотографий: JPG, PNG или WebP до 2 МБ каждое.`,
    );
  const images = entryImages(entry as { photo?: string; photos?: string[] });
  // Decode sequentially to bound the memory needed for one request.
  for (const image of images) await assertImageData(image);
}
