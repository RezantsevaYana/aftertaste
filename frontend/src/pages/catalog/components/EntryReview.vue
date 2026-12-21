<template>
  <p :id="textId" ref="text" class="entry-review" :class="{ 'entry-review--collapsed': long && !expanded }">{{ review }}</p>
  <button v-if="long" type="button" class="entry-review-toggle" :aria-expanded="expanded" :aria-controls="textId" @click="toggle">
    {{ expanded ? 'Свернуть' : 'Показать больше' }}
    <BaseIcon icon="lucide:chevron-down" />
  </button>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, useId } from 'vue'
import { BaseIcon } from '@/shared/ui'

defineProps<{ review: string }>()

// Свёрнуто видно 8 строк ($lines в entry-review.scss). Ради пары лишних строк
// кнопку не показываем.
const LONG_FROM_LINES = 11
const textId = useId()
const text = ref<HTMLElement>()
const long = ref(false)
const expanded = ref(false)
let observer: ResizeObserver | undefined

// Считаем строки, а не символы: они зависят от ширины экрана и переносов.
// scrollHeight — полная высота текста, даже когда он свёрнут.
function measure() {
  if (!text.value) return
  const lineHeight = parseFloat(getComputedStyle(text.value).lineHeight)
  long.value = text.value.scrollHeight > lineHeight * (LONG_FROM_LINES - 0.5)
}
async function toggle() {
  expanded.value = !expanded.value
  if (expanded.value) return
  await nextTick()
  // После сворачивания возвращаемся к началу рецензии, а не остаёмся под ней.
  text.value?.scrollIntoView({ block: 'nearest' })
}
onMounted(() => {
  measure()
  observer = new ResizeObserver(measure)
  if (text.value) observer.observe(text.value)
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<style scoped lang="scss" src="@/styles/catalog/entry-review.scss"></style>
