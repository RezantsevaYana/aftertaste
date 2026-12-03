<template>
  <button type="button" class="selection-tag" :aria-pressed="selected" :disabled="disabled" @click="emit('toggle')">
    <slot />
    <span class="selection-tag__mark" aria-hidden="true"><BaseIcon icon="lucide:plus" /></span>
  </button>
</template>

<script setup lang="ts">
import BaseIcon from '@/shared/ui/icons/BaseIcon.vue'

defineProps<{
  selected: boolean
  disabled?: boolean
}>()
const emit = defineEmits<{
  toggle: []
}>()
</script>

<style scoped lang="scss" src="@/styles/ui/selection-tag.scss"></style>
