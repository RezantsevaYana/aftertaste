// Глобальный канал ошибок: http-клиент и необработанные промисы сообщают сюда,
// AppRoot показывает окно. Так ни одна неожиданная ошибка не проходит незаметно.
export const APP_ERROR_EVENT = 'aftertaste:error'

export function reportAppError(message: string) {
  window.dispatchEvent(new CustomEvent<string>(APP_ERROR_EVENT, { detail: message }))
}
