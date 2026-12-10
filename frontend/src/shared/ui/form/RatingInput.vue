<template>
  <fieldset class="rating-field" :class="{ 'rating-field--invalid': error }">
    <legend class="field__label">
      <span>Твоя оценка</span>
      <span class="rating-hint">1 — не моё · 10 — на повтор</span>
    </legend>
    <div class="rating-control">
      <div ref="optionsElement" class="rating-options" @focusin="revealFocusedOption">
        <label
          v-for="option in ratingOptions"
          :key="option.value"
          class="rating-option"
          :class="option.classes"
          ><input
            v-model="model"
            type="radio"
            :name="radioName"
            :value="option.value"
            :aria-invalid="!!error"
            :aria-describedby="error ? errorId : undefined"
            :aria-label="option.label"
          /><span class="rating-number">{{ option.value }}</span></label
        >
      </div>
      <p class="rating-reaction" :class="{ 'rating-reaction--favorite': model === max, 'rating-reaction--low': model === min }" role="status" aria-live="polite">
        <Transition name="rating-phrase" mode="out-in"><span :key="reactionText">{{ reactionText }}</span></Transition>
      </p>
      <small v-if="error" :id="errorId" class="rating-error" role="alert">{{ error }}</small>
    </div>
  </fieldset>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, useId, watch } from 'vue'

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
    return {
      value,
      label: `${value} из ${props.max}`,
      classes: {
        'is-selected': model.value === value,
        'rating-option--favorite': value === 10,
        'rating-option--low': value === 1,
      },
    }
  }),
)

const model = defineModel<number>({ required: true })
const reactionText = computed(() => {
  const phrases: Record<number, string> = {
    1: 'Одного раза хватило.',
    2: 'Не моё.',
    3: 'Не моё.',
    4: 'Так себе.',
    5: 'Так себе.',
    6: 'Неплохо.',
    7: 'Хорошо.',
    8: 'Очень понравилось.',
    9: 'Почти идеально.',
    10: 'Это — на повтор.',
  }
  if (model.value < props.min) return 'Выбери оценку от 1 до 10.'
  return `${model.value} — ${phrases[model.value] ?? ''}`.trim()
})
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
onMounted(() => revealOption(optionsElement.value?.querySelector('.is-selected') ?? null, false))
watch(model, () => revealOption(optionsElement.value?.querySelector('.is-selected') ?? null, true), { flush: 'post' })
</script>

<style scoped lang="scss" src="@/styles/ui/rating-input.scss"></style>
