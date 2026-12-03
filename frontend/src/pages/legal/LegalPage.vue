<template>
  <div class="legal-page">
    <header class="legal-header">
      <a href="/" class="legal-brand"
        ><img
          src="/brand/vinyl-mark-drawn-v2.svg"
          width="28"
          height="28"
          alt=""
        />aftertaste</a
      ><a href="/">Вернуться в сервис</a>
    </header>
    <main class="legal-document">
      <p v-if="loading" role="status">Загружаем документ…</p>
      <div v-else-if="error" role="alert">
        <h1>Не удалось открыть документ</h1>
        <p>{{ error }}</p>
        <BaseButton @click="load">Попробовать снова</BaseButton>
      </div>
      <template v-else-if="document">
        <h1>{{ document.title }}</h1>
        <p class="legal-version">Версия {{ document.version }}</p>
        <p
          v-if="document.key === 'privacy' || document.key === 'terms'"
          class="legal-draft"
        >
          Рабочая редакция для закрытой бесплатной версии. Перед публичным
          запуском уточняются поставщики инфраструктуры и порядок хранения
          резервных копий.
        </p>
        <section v-for="section in document.sections" :key="section.title">
          <h2>{{ section.title }}</h2>
          <p v-for="paragraph in section.paragraphs" :key="paragraph">
            {{ paragraph }}
          </p>
        </section>
        <p class="legal-contact">
          Вопросы и обращения:
          <a href="mailto:yanarezantseva@yandex.ru">yanarezantseva@yandex.ru</a>
        </p>
      </template>
    </main>
    <nav class="legal-navigation" aria-label="Документы">
      <a
        v-for="item in links"
        :key="item.key"
        :href="item.url"
        :aria-current="item.key === documentKey ? 'page' : undefined"
        >{{ item.label }}</a
      >
    </nav>
  </div>
</template>
<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import {
  loadLegalDocument,
  type LegalDocument,
  type LegalKey,
} from '@/api/legal'
import { BaseButton } from '@/shared/ui'
const props = defineProps<{
  documentKey: LegalKey
}>()
const document = ref<LegalDocument>()
const loading = ref(true),
  error = ref('')
let alive = true
const links = [
  { key: 'privacy', label: 'Политика', url: '/legal/privacy' },
  { key: 'consent', label: 'Согласие', url: '/legal/consent' },
  { key: 'terms', label: 'Условия', url: '/legal/terms' },
  { key: 'cookies', label: 'Cookie', url: '/legal/cookies' },
]
async function load() {
  loading.value = true
  error.value = ''
  try {
    const result = await loadLegalDocument(props.documentKey)
    if (alive) {
      document.value = result
      window.document.title = `${result.title} · Aftertaste`
    }
  } catch {
    if (alive) error.value = 'Проверь подключение и попробуй снова.'
  } finally {
    if (alive) loading.value = false
  }
}
onMounted(load)
onBeforeUnmount(() => {
  alive = false
  window.document.title = 'Aftertaste'
})
</script>
<style scoped lang="scss" src="@/styles/legal/legal-page.scss"></style>
