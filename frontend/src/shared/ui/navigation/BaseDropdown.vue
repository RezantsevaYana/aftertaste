<template>
  <div ref="root" class="dropdown" @keydown.esc="onEscape" @focusout="onFocusOut">
    <button ref="trigger" type="button" class="dropdown-trigger" :aria-label="label" :aria-expanded="open" :aria-controls="panelId" :disabled="disabled" @click="open = !open">
      <slot name="trigger" />
    </button>
    <div v-if="open" :id="panelId" ref="panel" class="dropdown-panel" :class="{ 'dropdown-panel--start': align === 'start' }">
      <slot :close="close" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref, useId, watch } from 'vue'

withDefaults(defineProps<{
  label: string
  disabled?: boolean
  align?: 'start' | 'end'
}>(), { align: 'end' })
const root = ref<HTMLElement>()
const trigger = ref<HTMLButtonElement>()
const panel = ref<HTMLElement>()
const open = ref(false)
const panelId = useId()

// Меню всегда целиком внутри экрана (и окна, в котором стоит): если у края не хватает
// места, сдвигаем его. offsetLeft не учитывает анимацию появления, в отличие от rect.
const EDGE = 12
function fitPanel() {
  const box = root.value, menu = panel.value
  if (!box || !menu) return
  menu.style.translate = ''
  const bounds = box.closest('dialog')?.getBoundingClientRect()
  const min = Math.max(0, bounds?.left ?? 0) + EDGE
  const max = Math.min(document.documentElement.clientWidth, bounds?.right ?? Infinity) - EDGE
  const left = box.getBoundingClientRect().left + menu.offsetLeft
  const fitted = Math.max(min, Math.min(left, max - menu.offsetWidth))
  if (fitted !== left) menu.style.translate = `${fitted - left}px 0`
}
watch(open, value => {
  if (value) { void nextTick(fitPanel); window.addEventListener('resize', fitPanel) }
  else window.removeEventListener('resize', fitPanel)
})

function close(restoreFocus = true) {
  open.value = false
  if (restoreFocus) trigger.value?.focus()
}
// Esc закрывает только открытое меню; закрытое пропускает клавишу дальше,
// чтобы она закрыла модалку, в которой стоит меню.
function onEscape(event: KeyboardEvent) {
  if (!open.value) return
  event.preventDefault()
  event.stopPropagation()
  close()
}
function onPointerDown(event: PointerEvent) {
  if (event.target instanceof Node && !root.value?.contains(event.target)) close(false)
}
function onFocusOut(event: FocusEvent) {
  if (!(event.relatedTarget instanceof Node) || !root.value?.contains(event.relatedTarget)) close(false)
}
onMounted(() => document.addEventListener('pointerdown', onPointerDown))
onUnmounted(() => {
  document.removeEventListener('pointerdown', onPointerDown)
  window.removeEventListener('resize', fitPanel)
})
</script>

<style scoped lang="scss" src="@/styles/ui/base-dropdown.scss"></style>
