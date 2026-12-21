const MAX_SIDE = 2200
// Сервер принимает картинку до 2 МБ, а фото и скриншоты с телефона почти всегда больше.
const MAX_BYTES = 2 * 1024 * 1024

function loadImage(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Не удалось прочитать картинку'))
    image.src = url
  })
}

/**
 * Уменьшает картинку и сохраняет в JPEG, чтобы отправить можно было файл любого размера.
 * Формат проверяет сам браузер: что он смог открыть, то и подходит. Вместе с
 * пережатием из файла уходят метаданные, в том числе место съёмки.
 */
export async function readCompressedImage(file: File) {
  const url = URL.createObjectURL(file)
  try {
    const image = await loadImage(url)
    for (const side of [MAX_SIDE, 1600, 1100]) {
      const scale = Math.min(1, side / Math.max(image.naturalWidth, image.naturalHeight))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
      const context = canvas.getContext('2d')
      if (!context) break
      // У JPEG нет прозрачности: без подложки прозрачные места станут чёрными.
      context.fillStyle = '#fff'
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.drawImage(image, 0, 0, canvas.width, canvas.height)
      const data = canvas.toDataURL('image/jpeg', 0.85)
      // Safari держит память холста, пока его не обнулить: шесть фото подряд её исчерпают.
      canvas.width = canvas.height = 0
      if (data.startsWith('data:image/jpeg') && data.length * 0.75 <= MAX_BYTES) return data
    }
    throw new Error('Не удалось уменьшить картинку')
  } finally {
    URL.revokeObjectURL(url)
  }
}
