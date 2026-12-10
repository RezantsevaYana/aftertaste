import { beforeAll, describe, expect, it } from 'vitest';
import sharp from 'sharp';
import {
  assertEntryImages,
  assertImageData,
  MAX_ENTRY_PHOTOS,
  MAX_IMAGE_BYTES,
  readImageData,
} from './image-data.js';

let png: string;
let jpeg: string;
let webp: string;
beforeAll(async () => {
  const image = sharp({
    create: { width: 2, height: 2, channels: 3, background: '#ffffff' },
  });
  png = `data:image/png;base64,${(await image.clone().png().toBuffer()).toString('base64')}`;
  jpeg = `data:image/jpeg;base64,${(await image.clone().jpeg().toBuffer()).toString('base64')}`;
  webp = `data:image/webp;base64,${(await image.clone().webp().toBuffer()).toString('base64')}`;
});

describe('Image boundary validation', () => {
  it('accepts and decodes each supported format without rewriting the image', async () => {
    for (const value of [png, jpeg, webp]) {
      expect(readImageData(value)).not.toBeNull();
      await expect(assertImageData(value)).resolves.toBeUndefined();
    }
  });
  it.each([
    'https://example.invalid/photo.png',
    'javascript:alert(1)',
    'data:text/html;base64,PGgxPk9LPC9oMT4=',
    'data:image/svg+xml;base64,PHN2Zy8+',
    'data:image/png;base64,Ym9ndXM=',
    '',
    123,
    null,
  ])('rejects a non-image or remote source: %s', (value) => {
    expect(readImageData(value)).toBeNull();
  });
  it('rejects MIME/signature mismatches and invalid base64', () => {
    expect(readImageData(png.replace('image/png', 'image/jpeg'))).toBeNull();
    expect(readImageData(png + '!')).toBeNull();
    expect(readImageData(png.replace(/=+$/, '') + '===')).toBeNull();
  });
  it('checks decoded byte length as well as encoded length', () => {
    const data = Buffer.alloc(MAX_IMAGE_BYTES + 1);
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(data);
    expect(
      readImageData(`data:image/png;base64,${data.toString('base64')}`),
    ).toBeNull();
  });
  it('rejects a file with the right signature but no decodable image', async () => {
    const forged = `data:image/png;base64,${Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).toString('base64')}`;
    expect(readImageData(forged)).not.toBeNull();
    await expect(assertImageData(forged)).rejects.toThrow(
      'Не удалось прочитать',
    );
  });
  it('rejects a compressed image with too many pixels before a full decode', async () => {
    const data = await sharp({
      create: { width: 6500, height: 6500, channels: 3, background: '#ffffff' },
    })
      .png()
      .toBuffer();
    expect(data.length).toBeLessThan(MAX_IMAGE_BYTES);
    await expect(
      assertImageData(`data:image/png;base64,${data.toString('base64')}`),
    ).rejects.toThrow('Не удалось прочитать');
  });
  it('counts unique legacy and current photos together and bounds the number decoded', async () => {
    await expect(
      assertEntryImages({ photo: png, photos: [png, jpeg, webp] }),
    ).resolves.toBeUndefined();
    await expect(
      assertEntryImages({
        photos: Array.from(
          { length: MAX_ENTRY_PHOTOS + 1 },
          (_, index) => `image-${index}`,
        ),
      }),
    ).rejects.toThrow('до 6');
  });
});
