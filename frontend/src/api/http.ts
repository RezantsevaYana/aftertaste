const API_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')

export class ApiError extends Error {
  constructor(message: string, public status: number, public field?: string) {
    super(message)
  }
}

// Мобильная сеть иногда обрывает запрос до сервера, поэтому безопасные запросы повторяем сами.
const RETRY_DELAYS = [400, 1200]
// Сервер начинает отвечать на чтение за доли секунды: если ответа нет так долго, соединение зависло.
const READ_TIMEOUT = 8_000

export interface ApiRequestOptions extends RequestInit {
  /** Можно ли повторить запрос после обрыва связи. По умолчанию — только чтение и PUT. */
  retry?: boolean
}

async function send(url: string, init: RequestInit, timeout: number) {
  const controller = new AbortController()
  const outer = init.signal
  const abort = () => controller.abort(outer?.reason)
  if (outer?.aborted) abort()
  outer?.addEventListener('abort', abort, { once: true })
  const timer = timeout ? window.setTimeout(() => controller.abort(), timeout) : undefined
  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } finally {
    // Ограничиваем только ожидание ответа, а не загрузку его содержимого.
    window.clearTimeout(timer)
  }
}

async function sendWithRetry(url: string, { retry, ...init }: ApiRequestOptions) {
  const method = init.method ?? 'GET'
  const delays = retry ?? ['GET', 'PUT'].includes(method) ? RETRY_DELAYS : []
  for (let attempt = 0; ; attempt++) {
    try {
      return await send(url, init, method === 'GET' ? READ_TIMEOUT : 0)
    } catch (error) {
      if (init.signal?.aborted) throw error
      const delay = delays[attempt]
      if (delay === undefined) throw new Error('Нет связи с сервером. Проверь интернет и попробуй ещё раз.')
      await new Promise(resolve => window.setTimeout(resolve, delay))
      init.signal?.throwIfAborted()
    }
  }
}

export async function apiRequest<T>(path: string, options?: ApiRequestOptions): Promise<T> {
  const response = await sendWithRetry(`${API_URL}/api${path}`, {
    ...options,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-Aftertaste-Request': '1', ...options?.headers },
  })
  if (!response.ok) {
    if (response.status === 401 && !path.startsWith('/auth/')) {
      window.dispatchEvent(new Event('aftertaste:session-expired'))
    }
    const details = await response.json().catch(() => undefined) as { message?: string | string[]; field?: string } | undefined
    const message = Array.isArray(details?.message) ? details.message.join(', ') : details?.message
    throw new ApiError(response.status === 413
      ? 'Запись слишком большая. Удали часть фотографий и попробуй снова.'
      : message || `Ошибка сервера (${response.status})`, response.status, details?.field)
  }
  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}
