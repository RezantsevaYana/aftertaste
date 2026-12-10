<template>
  <button
    type="button"
    class="selection-tag"
    :class="{ 'selection-tag--add': add }"
    :aria-pressed="add ? undefined : selected"
    :disabled="disabled"
    @click="emit('toggle')"
  >
    <BaseIcon v-if="add" icon="lucide:plus" />
    <slot />
    <span v-if="!add" class="selection-tag__mark" aria-hidden="true"><BaseIcon icon="lucide:plus" /></span>
  </button>
</template>

<script setup lang="ts">
import BaseIcon from '@/shared/ui/icons/BaseIcon.vue'

defineProps<{
  selected?: boolean
  disabled?: boolean
  /** Пунктирный тег «+ Своя …»: не переключается, а открывает создание. */
  add?: boolean
}>()
const emit = defineEmits<{
  toggle: []
}>()
</script>

<style scoped lang="scss" src="@/styles/ui/selection-tag.scss"></style>
