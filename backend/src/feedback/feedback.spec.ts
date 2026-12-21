import { readFeedback } from './feedback.js';

const id = '3f0c1c1e-6c1b-4a53-9d0e-0c6d6a0f7b11';
const pixel =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

describe('Feedback message', () => {
  it('trims the text and keeps the screenshots', async () => {
    await expect(
      readFeedback({ id, kind: 'bug', text: ' Не открывается ', photos: [pixel] }),
    ).resolves.toEqual({ id, kind: 'bug', text: 'Не открывается', photos: [pixel] });
  });
  it.each([
    null,
    { id: 'x', kind: 'bug', text: 'a' },
    { id, kind: 'other', text: 'a' },
    { id, kind: 'idea', text: '  ' },
    { id, kind: 'idea', text: 'x'.repeat(4001) },
    { id, kind: 'idea', text: 'a', photos: Array(4).fill(pixel) },
    { id, kind: 'idea', text: 'a', photos: [42] },
    { id, kind: 'idea', text: 'a', photos: ['data:image/svg+xml;base64,PHN2Zz4='] },
  ])('rejects invalid input %#', async (body) => {
    await expect(readFeedback(body)).rejects.toThrow();
  });
});
