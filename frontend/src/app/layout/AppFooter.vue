<template>
  <footer class="site-footer">
    <div class="site-footer__inner">
    <span>Можно не соглашаться с критиками</span>
    <nav aria-label="Документы и приложение">
      <button type="button" :disabled="feedbackLoading" @click="showFeedback">
        {{ feedbackLoading ? 'Открываем…' : 'Обратная связь' }}
      </button>
      <button v-if="pwa.available" type="button" @click="pwa.openGuide">Установить приложение</button>
      <a href="/legal/privacy" target="_blank" rel="noopener"
        >Конфиденциальность</a
      ><a href="/legal/terms" target="_blank" rel="noopener">Условия</a
      ><a href="/legal/cookies" target="_blank" rel="noopener">Cookie</a>
    </nav>
    </div>
    <p v-if="feedbackError" class="site-footer__error" role="alert">
      Форма не отвечает. Попробуй ещё раз через минуту. Если не поможет, отключи блокировщик рекламы или VPN.
    </p>
  </footer>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { usePwaStore } from '@/stores/pwa'
import { openFeedback } from '@/shared/lib/involveo'

const pwa = usePwaStore()
const feedbackLoading = ref(false)
const feedbackError = ref(false)

async function showFeedback() {
  feedbackLoading.value = true
  feedbackError.value = false
  try {
    await openFeedback()
  } catch {
    feedbackError.value = true
  } finally {
    feedbackLoading.value = false
  }
}
</script>

<style scoped lang="scss" src="@/styles/layout/app-footer.scss"></style>
