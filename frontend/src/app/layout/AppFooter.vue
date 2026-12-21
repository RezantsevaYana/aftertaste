<template>
  <footer class="site-footer">
    <div class="site-footer__inner">
    <span>Можно не соглашаться с критиками</span>
    <nav aria-label="Документы и приложение">
      <button type="button" @click="feedbackOpen = true">Обратная связь</button>
      <button v-if="pwa.available" type="button" @click="pwa.openGuide">Установить приложение</button>
      <a href="/legal/privacy" target="_blank" rel="noopener"
        >Конфиденциальность</a
      ><a href="/legal/terms" target="_blank" rel="noopener">Условия</a
      ><a href="/legal/cookies" target="_blank" rel="noopener">Cookie</a>
    </nav>
    </div>
    <FeedbackModal v-if="feedbackOpen" v-model="feedbackDraft" @close="feedbackOpen = false" @sent="onSent" />
    <BaseToast v-if="feedbackSent" status="success" title="Спасибо!" message="Сообщение отправлено" @close="feedbackSent = false" />
  </footer>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { usePwaStore } from '@/stores/pwa'
import { FeedbackModal, createFeedbackDraft } from '@/features/feedback'
import { BaseToast } from '@/shared/ui'

const pwa = usePwaStore()
const feedbackOpen = ref(false)
const feedbackSent = ref(false)
const feedbackDraft = ref(createFeedbackDraft())

function onSent() {
  feedbackDraft.value = createFeedbackDraft()
  feedbackSent.value = true
}
</script>

<style scoped lang="scss" src="@/styles/layout/app-footer.scss"></style>
