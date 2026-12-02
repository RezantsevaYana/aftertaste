<template>
  <ErrorPage v-if="failure || previewServerError" :key="recoveryAttempt" :status="500" @retry="retry" />
  <AdminPage v-else-if="adminPath" />
  <ErrorPage v-else-if="unknownPath" :status="404" />
  <App v-else :key="recoveryAttempt" />
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, onErrorCaptured, onMounted, onUnmounted, ref } from 'vue'
import App from '@/app/App.vue'
import { ErrorPage } from '@/pages/error'

const AdminPage = defineAsyncComponent(() => import('@/pages/admin').then(module => module.AdminPage))
const path = ref(window.location.pathname)
const failure = ref(false)
const recoveryAttempt = ref(0)
const basePath = new URL(import.meta.env.BASE_URL, window.location.origin).pathname
const adminPath = computed(() => ['/admin', '/admin/', '/admin/users', '/admin/entries', '/admin/categories', '/admin/audit'].includes(path.value.replace(/\/$/, '')))
const previewServerError = computed(() => path.value === `${basePath}500`)
const unknownPath = computed(() => path.value !== basePath && path.value !== `${basePath}index.html`)
function syncPath() { path.value = window.location.pathname }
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
onMounted(() => window.addEventListener('popstate', syncPath))
onUnmounted(() => window.removeEventListener('popstate', syncPath))
</script>
