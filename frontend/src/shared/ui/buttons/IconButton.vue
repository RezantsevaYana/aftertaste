<template>
  <button ref="button" v-bind="$attrs" type="button" class="icon-button" :class="{ [`icon-button--${size}`]: size, [`icon-button--${tone}`]: tone }" :aria-label="label" :title="tooltip === undefined ? label : undefined" :aria-describedby="describedBy" @pointerenter="showOnHover" @pointerleave="hideTooltip" @focus="showOnFocus" @blur="hideTooltip" @click="hideTooltip" @keydown="onKeydown">
    <BaseIcon :icon="icon" />
  <Teleport v-if="tooltip" :to="popupTarget">
    <span v-if="tooltipVisible" :id="tooltipId" ref="tooltipElement" class="icon-tooltip" role="tooltip" :style="floatingStyles">{{ label }}</span>
  </Teleport>
  </button>
</template>

<script setup lang="ts">
import BaseIcon from '@/shared/ui/icons/BaseIcon.vue'
import { computed, onBeforeUnmount, ref, useAttrs, useId } from 'vue'
import { autoUpdate, flip, offset, shift, useFloating } from '@floating-ui/vue'
import { usePopupTarget } from '@/shared/composables/usePopupTarget'

defineOptions({ inheritAttrs: false })
const props = withDefaults(defineProps<{
  icon: string
  label: string
  size?: 'compact' | 'dense'
  tooltip?: boolean
  tone?: 'neutral' | 'danger'
}>(), { tooltip: undefined })
const attrs = useAttrs()
const button = ref<HTMLElement>()
const tooltipElement = ref<HTMLElement>()
const tooltipVisible = ref(false)
const tooltipId = useId()
const popupTarget = usePopupTarget(button)
const { floatingStyles } = useFloating(button, tooltipElement, {
  strategy: 'fixed',
  placement: 'bottom-end',
  whileElementsMounted: autoUpdate,
  middleware: [offset(8), flip({ padding: 8 }), shift({ padding: 8 })],
})
const describedBy = computed(() => [attrs['aria-describedby'], tooltipVisible.value ? tooltipId : ''].filter(Boolean).join(' ') || undefined)
let tooltipTimer: ReturnType<typeof setTimeout> | undefined
function showOnHover(event: PointerEvent) {
  if (!props.tooltip || event.pointerType !== 'mouse' || attrs.disabled) return
  clearTimeout(tooltipTimer)
  tooltipTimer = setTimeout(() => { tooltipVisible.value = true }, 300)
}
function showOnFocus() {
  if (props.tooltip && button.value?.matches(':focus-visible')) tooltipVisible.value = true
}
function hideTooltip() {
  clearTimeout(tooltipTimer)
  tooltipVisible.value = false
}
function onKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape' || !tooltipVisible.value) return
  event.preventDefault()
  event.stopPropagation()
  hideTooltip()
}
onBeforeUnmount(hideTooltip)
</script>

<style scoped lang="scss" src="@/styles/ui/icon-button.scss"></style>
