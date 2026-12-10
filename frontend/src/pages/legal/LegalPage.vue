<template>
  <div class="legal-page">
    <header class="legal-header">
      <div class="legal-header__inner">
        <a href="/" class="legal-brand"
          ><img
            src="/brand/vinyl-mark-drawn-v2.svg"
            width="30"
            height="30"
            alt=""
          />aftertaste</a
        >
        <a href="/" class="legal-back"><BaseIcon icon="lucide:arrow-left" />Вернуться в сервис</a>
      </div>
    </header>
    <div class="legal-layout">
      <nav class="legal-navigation" aria-label="Документы">
        <p class="legal-navigation__title">Документы</p>
        <a
          v-for="item in links"
          :key="item.key"
          :href="item.url"
          :aria-current="item.key === documentKey ? 'page' : undefined"
          >{{ item.label }}</a
        >
      </nav>
      <main class="legal-document">
        <div v-if="loading" class="legal-skeleton" role="status" aria-label="Загружаем документ">
          <BaseSkeleton class="legal-skeleton__title" />
          <BaseSkeleton class="legal-skeleton__meta" />
          <BaseSkeleton v-for="n in 6" :key="n" class="legal-skeleton__line" />
        </div>
        <div v-else-if="error" role="alert" class="legal-error">
          <h1>Не удалось открыть документ</h1>
          <p>{{ error }}</p>
          <BaseButton @click="load">Попробовать снова</BaseButton>
        </div>
        <article v-else-if="document" class="legal-article">
          <p class="legal-version">Версия {{ document.version }}</p>
          <h1>{{ document.title }}</h1>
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
          <p v-if="document.contactEmail" class="legal-contact">
            Вопросы и обращения:
            <a :href="`mailto:${document.contactEmail}`">{{ document.contactEmail }}</a>
          </p>
        </article>
      </main>
    </div>
  </div>
</template>
<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import {
  loadLegalDocument,
  type LegalDocument,
  type LegalKey,
} from '@/api/legal'
import { BaseButton, BaseSkeleton } from '@/shared/ui'
import BaseIcon from '@/shared/ui/icons/BaseIcon.vue'
const props = defineProps<{
  documentKey: LegalKey
}>()
const document = ref<LegalDocument>()
const loading = ref(true),
  error = ref('')
let alive = true
const links = [
  { key: 'privacy', label: 'Политика конфиденциальности', url: '/legal/privacy' },
  { key: 'consent', label: 'Согласие на обработку данных', url: '/legal/consent' },
  { key: 'terms', label: 'Условия использования', url: '/legal/terms' },
  { key: 'cookies', label: 'Файлы cookie', url: '/legal/cookies' },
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
