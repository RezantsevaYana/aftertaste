<template>
  <div class="error-page" :class="{ 'error-page--embedded': embedded }">
    <header v-if="!embedded" class="error-header">
      <a class="error-brand" :href="homeUrl"><img src="/brand/vinyl-mark-drawn-v2.svg" alt="" width="30" height="30" />aftertaste</a>
    </header>
    <section class="error-content" aria-labelledby="error-title">
      <div class="error-code" aria-hidden="true"><span>{{ firstDigit }}</span><img src="/brand/vinyl-mark-drawn-v2.svg" alt="" width="108" height="108" /><span>{{ lastDigit }}</span></div>
      <h1 id="error-title" ref="heading" tabindex="-1">{{ title }}</h1>
      <p class="error-description">{{ description }}</p>
      <div class="error-actions">
        <BaseButton v-if="status === 500" rotate-icon :loading="loading" loading-label="Открываем…" @click="emit('retry')"><BaseIcon icon="lucide:rotate-ccw" />Попробовать снова</BaseButton>
        <BaseButton :variant="status === 404 ? 'primary' : 'secondary'" :disabled="loading" @click="goHome">На главную</BaseButton>
      </div>
      <p class="error-caption">{{ caption }}</p>
    </section>
    <footer v-if="!embedded" class="error-footer">Можно не соглашаться с критиками</footer>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { BaseButton, BaseIcon } from '@/shared/ui'

const props = withDefaults(defineProps<{
  status: 404 | 500
  embedded?: boolean
  loading?: boolean
}>(), { embedded: false, loading: false })
const emit = defineEmits<{
  retry: []
}>()
const previousTitle = document.title
const homeUrl = import.meta.env.BASE_URL
const heading = ref<HTMLHeadingElement>()
const firstDigit = computed(() => props.status === 404 ? '4' : '5')
const lastDigit = computed(() => props.status === 404 ? '4' : '0')
const title = computed(() => props.status === 404 ? 'Эта страница не нашлась' : 'Что-то пошло не так')
const description = computed(() => props.status === 404
  ? 'Возможно, в адресе опечатка или ссылка уже не работает.'
  : 'Не удалось открыть страницу. Попробуй ещё раз через некоторое время.')
const caption = computed(() => props.status === 404
  ? 'Вернись на главную, чтобы продолжить.'
  : 'Если ошибка повторяется, зайди чуть позже.')
function goHome() { window.location.assign(homeUrl) }
onMounted(() => {
  document.title = `${props.status} — ${title.value} · Aftertaste`
  heading.value?.focus({ preventScroll: true })
})
onUnmounted(() => { document.title = previousTitle })
</script>

<style scoped lang="scss" src="@/styles/error/error-page.scss"></style>
