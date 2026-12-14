<template>
  <div class="segmented" role="radiogroup" :aria-label="label" @keydown="onKeydown">
    <button
      v-for="option in options"
      :key="option.value"
      ref="buttons"
      type="button"
      role="radio"
      class="segmented__option"
      :class="{ 'is-active': model === option.value }"
      :aria-checked="model === option.value"
      :tabindex="model === option.value ? 0 : -1"
      :disabled="disabled"
      @click="model = option.value"
    >{{ option.label }}</button>
  </div>
</template>

<script setup lang="ts" generic="T extends string">
import { ref } from 'vue'

const props = defineProps<{
  label: string
  options: { value: T; label: string }[]
  disabled?: boolean
}>()
const model = defineModel<T>({ required: true })
const buttons = ref<HTMLButtonElement[]>([])

// Стрелки переключают вариант, как в нативной группе радиокнопок.
function onKeydown(event: KeyboardEvent) {
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return
  event.preventDefault()
  const index = props.options.findIndex(option => option.value === model.value)
  const step = event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1
  const next = (index + step + props.options.length) % props.options.length
  model.value = props.options[next]!.value
  buttons.value[next]?.focus()
}
</script>

<style scoped lang="scss" src="@/styles/ui/segmented-control.scss"></style>
