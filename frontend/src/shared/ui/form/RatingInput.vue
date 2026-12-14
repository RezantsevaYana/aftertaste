<template>
  <fieldset class="rating-field" :class="{ 'rating-field--invalid': error }">
    <legend class="field__label">
      <span>Твоя оценка</span>
      <span class="rating-hint">из {{ max }}</span>
    </legend>
    <div class="rating-control">
      <div
        ref="optionsElement"
        class="rating-options"
        :class="{ 'has-value': model >= min, 'is-scrolled-end': scrolledEnd }"
        @scroll.passive="updateScrollEnd"
        @focusin="revealFocusedOption"
      >
        <label
          v-for="option in ratingOptions"
          :key="option.value"
          class="rating-option"
          :class="{
            'is-selected': model === option.value,
            'is-low': model === option.value && option.value === min,
            'is-reacting-favorite': reaction === 'favorite' && option.value === model,
            'is-reacting-low': reaction === 'low' && option.value === model,
          }"
          ><input
            v-model="model"
            type="radio"
            :name="radioName"
            :value="option.value"
            :aria-invalid="!!error"
            :aria-describedby="error ? errorId : undefined"
            :aria-label="option.label"
          /><span class="rating-disc" aria-hidden="true"><span class="rating-number">{{ option.value }}</span></span><span
            v-if="reaction && option.value === model"
            :key="reactionKey"
            class="rating-burst"
            :class="`rating-burst--${reaction}`"
            aria-hidden="true"
            ><i v-for="index in reaction === 'favorite' ? 6 : 4" :key="index"><svg v-if="reaction === 'favorite'" viewBox="0 0 24 24"><path d="M9 18V5l11-2v13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /><circle cx="6" cy="18" r="3" fill="currentColor" /><circle cx="17" cy="16" r="3" fill="currentColor" /></svg></i></span
          ></label
        >
      </div>
      <small v-if="error" :id="errorId" class="rating-error" role="alert">{{ error }}</small>
    </div>
  </fieldset>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'

const props = defineProps<{
  error?: string
  min: number
  max: number
}>()
const errorId = useId()
const radioName = useId()
const ratingOptions = computed(() =>
  Array.from({ length: props.max - props.min + 1 }, (_, index) => {
    const value = props.min + index
    return { value, label: `${value} из ${props.max}` }
  }),
)

const model = defineModel<number>({ required: true })
// Реакция на крайние оценки — только движение, без текста: 10 — пластинка
// раскручивается и разлетаются ноты, 1 — «заедает» и осыпается пыль.
const reaction = ref<'favorite' | 'low' | null>(null)
const reactionKey = ref(0)
let reactionTimer: ReturnType<typeof setTimeout> | undefined
watch(model, (value, previous) => {
  if (value === previous) return
  clearTimeout(reactionTimer)
  reaction.value = value === props.max ? 'favorite' : value === props.min ? 'low' : null
  if (!reaction.value) return
  reactionKey.value += 1
  reactionTimer = setTimeout(() => { reaction.value = null }, 1400)
})
onBeforeUnmount(() => clearTimeout(reactionTimer))
const optionsElement = ref<HTMLElement>()

function revealOption(option: HTMLElement | null, smooth: boolean) {
  const container = optionsElement.value
  if (!container || !option || container.scrollWidth <= container.clientWidth) return
  const bounds = container.getBoundingClientRect()
  const item = option.getBoundingClientRect()
  if (item.left >= bounds.left + 6 && item.right <= bounds.right - 6) return
  container.scrollTo({
    left: container.scrollLeft + item.left - bounds.left - (container.clientWidth - item.width) / 2,
    behavior: smooth && !window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'instant',
  })
}
function revealFocusedOption(event: FocusEvent) {
  revealOption((event.target as HTMLElement).closest('.rating-option'), true)
}
// Форма монтируется до открытия окна, когда у ленты ещё нет ширины: выбранную
// пластинку показываем, как только лента получила размер.
// Затухание справа подсказывает, что лента прокручивается; в конце оно не нужно.
const scrolledEnd = ref(false)
function updateScrollEnd() {
  const container = optionsElement.value
  if (container) scrolledEnd.value = container.scrollLeft + container.clientWidth >= container.scrollWidth - 2
}
let sizeObserver: ResizeObserver | undefined
onMounted(() => {
  const container = optionsElement.value
  if (!container) return
  sizeObserver = new ResizeObserver(() => {
    if (!container.clientWidth) return
    revealOption(container.querySelector('.is-selected'), false)
    updateScrollEnd()
    sizeObserver?.disconnect()
  })
  sizeObserver.observe(container)
})
onBeforeUnmount(() => sizeObserver?.disconnect())
watch(model, () => revealOption(optionsElement.value?.querySelector('.is-selected') ?? null, true), { flush: 'post' })
</script>

<style scoped lang="scss" src="@/styles/ui/rating-input.scss"></style>
