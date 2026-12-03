<template>
  <Teleport to="body">
    <Transition name="cookie-banner-motion">
      <aside
        v-if="visible"
        class="cookie-banner"
        aria-label="Использование cookie"
      >
        <p>
          Используем техническую cookie, чтобы сохранять вход в аккаунт. Без
          рекламы и аналитики.
          <a href="/legal/cookies" target="_blank" rel="noopener">Подробнее</a>
        </p>
        <BaseButton size="compact" @click="acknowledge">Понятно</BaseButton>
      </aside>
    </Transition>
  </Teleport>
</template>
<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref } from 'vue'
import { BaseButton } from '@/shared/ui'

// A local display preference, separate from the server's legal confirmations.
const storageKey = 'aftertaste:cookie-notice'
const noticeVersion = '1'
const visible = ref(false)
function readAcknowledgement() {
  try {
    visible.value = localStorage.getItem(storageKey) !== noticeVersion
  } catch {
    visible.value = true
  }
}
function acknowledge() {
  try {
    localStorage.setItem(storageKey, noticeVersion)
  } catch {
    /* Still dismiss when storage is unavailable. */
  }
  visible.value = false
}
function syncTabs(event: StorageEvent) {
  if (event.key === storageKey || event.key === null) readAcknowledgement()
}
onMounted(() => {
  readAcknowledgement()
  window.addEventListener('storage', syncTabs)
})
onBeforeUnmount(() => window.removeEventListener('storage', syncTabs))
</script>
<style scoped lang="scss" src="@/styles/ui/cookie-banner.scss"></style>
