// Web Push в браузере: поддержка, разрешение и подписка этого устройства. Без знания об API.

/**
 * supported — можно включать; insecure — нужен https (localhost подходит);
 * ios-install — iPhone/iPad присылает пуши только приложению на экране «Домой»;
 * no-worker — service worker не запущен (режим разработки); unsupported — браузер не умеет.
 */
export type PushSupport = 'supported' | 'insecure' | 'ios-install' | 'no-worker' | 'unsupported'

export async function detectPushSupport(ios: boolean, standalone: boolean): Promise<PushSupport> {
  if (!window.isSecureContext) return 'insecure'
  const capable = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
  if (ios && !standalone) return 'ios-install'
  if (!capable) return 'unsupported'
  return (await navigator.serviceWorker.getRegistration()) ? 'supported' : 'no-worker'
}

export const notificationPermission = (): NotificationPermission =>
  'Notification' in window ? Notification.permission : 'denied'

export async function currentPushSubscription() {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return null
  const registration = await navigator.serviceWorker.getRegistration()
  return (await registration?.pushManager.getSubscription()) ?? null
}

/** Разрешение спрашивается здесь — вызывать только по нажатию пользователя. */
export async function subscribePush(publicKey: string) {
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return null
  const registration = await navigator.serviceWorker.ready
  const existing = await registration.pushManager.getSubscription()
  if (existing) return existing
  return registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: base64UrlToBytes(publicKey),
  })
}

/** Отписывает браузер; возвращает адрес подписки, чтобы убрать его и на сервере. */
export async function unsubscribePush() {
  const subscription = await currentPushSubscription()
  if (!subscription) return null
  const { endpoint } = subscription
  await subscription.unsubscribe()
  return endpoint
}

function base64UrlToBytes(value: string) {
  const base64 = (value + '='.repeat((4 - (value.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  return Uint8Array.from(atob(base64), char => char.charCodeAt(0))
}
