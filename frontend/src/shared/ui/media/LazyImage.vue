<template>
  <span ref="root" class="lazy-image" :class="{ 'lazy-image--loaded': loaded }" :aria-busy="!loaded && !failed">
    <BaseSkeleton v-if="!loaded && !failed" class="lazy-image-placeholder" />
    <img v-if="visible && !failed" :key="src" :src="src" :alt="alt" loading="lazy" decoding="async" @load="reveal" @error="failed = true" />
    <slot v-if="failed" name="fallback">
      <span class="lazy-image-fallback" role="img" :aria-label="alt ? `Не удалось загрузить: ${alt}` : 'Изображение недоступно'"><BaseIcon icon="lucide:image" /></span>
    </slot>
  </span>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import BaseSkeleton from '@/shared/ui/feedback/BaseSkeleton.vue'
import BaseIcon from '@/shared/ui/icons/BaseIcon.vue'

const props = defineProps<{
  src: string
  alt: string
}>()
const root = ref<HTMLElement>()
const visible = ref(false)
const loaded = ref(false)
const failed = ref(false)
let observer: IntersectionObserver | undefined
let generation = 0
async function reveal(event: Event) {
  const image = event.target as HTMLImageElement
  const version = generation
  try { await image.decode() } catch { /* A loaded image can still be displayed if decode is unavailable. */ }
  if (version === generation) loaded.value = image.naturalWidth > 0
}
watch(() => props.src, () => { generation++; loaded.value = false; failed.value = !props.src }, { flush: 'sync' })
onMounted(() => {
  if (!('IntersectionObserver' in window)) { visible.value = true; return }
  observer = new IntersectionObserver(([entry]) => {
    if (!entry?.isIntersecting) return
    visible.value = true
    observer?.disconnect()
  }, { rootMargin: '320px' })
  if (root.value) observer.observe(root.value)
})
onBeforeUnmount(() => { generation++; observer?.disconnect() })
</script>

<style scoped lang="scss" src="@/styles/ui/lazy-image.scss"></style>
