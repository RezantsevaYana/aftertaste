<template>
  <ErrorPage
    v-if="failure || previewServerError"
    :key="recoveryAttempt"
    :status="500"
    @retry="retry"
  />
  <AdminPage v-else-if="adminPath" />
  <LegalPage v-else-if="legalKey" :key="legalKey" :document-key="legalKey" />
  <ErrorPage v-else-if="unknownPath" :status="404" />
  <App v-else :key="recoveryAttempt" />
  <CookieBanner />
  <ErrorModal v-if="appError" :message="appError" @close="appError = ''" />
</template>

<script setup lang="ts">
import {
  computed,
  defineAsyncComponent,
  onErrorCaptured,
  onMounted,
  onUnmounted,
  ref,
} from 'vue'
import App from '@/app/App.vue'
import { CookieBanner } from '@/features/legal-consent'
import { ErrorPage } from '@/pages/error'
import { parseRoute } from '@/shared/lib/app-route'
import { APP_ERROR_EVENT } from '@/shared/lib/app-error'
import { ErrorModal } from '@/shared/ui'

import type { LegalKey } from '@/api/legal'
const LegalPage = defineAsyncComponent(
  () => import('@/pages/legal/LegalPage.vue'),
)
const legalKey = computed(() => {
  const key = path.value.replace(/\/$/, '').split('/')
  return key.length === 3 &&
    key[1] === 'legal' &&
    ['privacy', 'consent', 'terms', 'cookies'].includes(key[2] ?? '')
    ? (key[2] as LegalKey)
    : undefined
})
const AdminPage = defineAsyncComponent(() =>
  import('@/pages/admin').then((module) => module.AdminPage),
)
const path = ref(window.location.pathname)
const failure = ref(false)
const recoveryAttempt = ref(0)
const basePath = new URL(import.meta.env.BASE_URL, window.location.origin)
  .pathname
const adminPath = computed(() =>
  [
    '/admin',
    '/admin/',
    '/admin/users',
    '/admin/entries',
    '/admin/categories',
    '/admin/feedback',
    '/admin/audit',
  ].includes(path.value.replace(/\/$/, '')),
)
const previewServerError = computed(() => path.value === `${basePath}500`)
const unknownPath = computed(() => !parseRoute(path.value))
function syncPath() {
  path.value = window.location.pathname
}
function retry() {
  if (previewServerError.value) {
    window.location.assign(import.meta.env.BASE_URL)
    return
  }
  failure.value = false
  recoveryAttempt.value++
  document.title = 'Aftertaste'
}
onErrorCaptured((error) => {
  console.error('Aftertaste: не удалось отобразить приложение', error)
  failure.value = true
  // Do not let the same error propagate into another Vue error handler.
  return false
})
// Глобальное окно ошибок: всплывает всё, что прислал http-клиент, и промисы, которые никто не поймал.
// Пока окно открыто, новые ошибки его не перебивают — первая обычно и есть причина.
const appError = ref('')
function showAppError(message: string) {
  if (!appError.value) appError.value = message
}
function onAppError(event: Event) {
  showAppError((event as CustomEvent<string>).detail)
}
function onUnhandledRejection(event: PromiseRejectionEvent) {
  const reason = event.reason as { name?: string; reported?: boolean } | undefined
  if (reason?.name === 'AbortError' || reason?.reported) return
  console.error('Aftertaste: необработанная ошибка', reason)
  showAppError('Не получилось выполнить действие. Обнови страницу и попробуй ещё раз. Если повторится — напиши нам через «Обратную связь» внизу страницы.')
}
onMounted(() => {
  window.addEventListener('popstate', syncPath)
  window.addEventListener(APP_ERROR_EVENT, onAppError)
  window.addEventListener('unhandledrejection', onUnhandledRejection)
})
onUnmounted(() => {
  window.removeEventListener('popstate', syncPath)
  window.removeEventListener(APP_ERROR_EVENT, onAppError)
  window.removeEventListener('unhandledrejection', onUnhandledRejection)
})
</script>
