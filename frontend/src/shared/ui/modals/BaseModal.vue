<template>
  <Teleport to="body">
    <Transition name="modal-motion" appear @after-leave="finishClose">
    <dialog
      v-if="visible"
      ref="dialog"
      :id="dialogId"
      class="modal"
      :class="{ 'modal--dragging': dragging, 'modal--closing': closing, 'modal--compact': compact, 'modal--wide': wide, 'modal--cover': !!$slots.cover }"
      :style="style"
      :aria-labelledby="titleId"
      tabindex="-1"
      @cancel.prevent="requestClose"
      @pointerdown="pressedOnBackdrop = isBackdrop($event)"
      @click="closeOnBackdrop"
    >
      <div
        class="modal__drag-area"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="onPointerCancel"
        @lostpointercapture="onPointerCancel"
      >
      <div class="modal__handle" aria-hidden="true"><span /></div>
      </div>
      <div class="modal__body">
      <template v-if="$slots.cover">
        <div class="modal__cover">
          <slot name="cover" />
          <IconButton class="modal__back" icon="lucide:chevron-left" label="Назад" :tooltip="false" @click="requestClose" />
          <div class="modal__cover-actions" role="group" aria-label="Действия окна">
            <slot name="header-actions" />
            <IconButton class="modal__close" icon="lucide:x" label="Закрыть окно" :tooltip="false" @click="requestClose" />
          </div>
        </div>
        <div class="modal__content modal__content--cover" :class="{ 'modal__content--bottom': $slots.bottom }">
        <header class="modal__header modal__header--cover">
          <div class="modal__title-row">
            <h2 :id="titleId"><slot name="title">{{ title }}</slot></h2>
            <slot name="title-aside" />
          </div>
          <slot name="subtitle" />
        </header>
        <div class="modal__cover-body">
          <!-- bottom — последним над кнопками; на телефоне окно во весь экран, и он прижат к ним. -->
          <template v-if="$slots.bottom"><div class="modal__cover-main"><slot /></div><div class="modal__cover-bottom"><slot name="bottom" /></div></template>
          <slot v-else />
        </div>
        </div>
      </template>
      <template v-else>
      <header class="modal__header">
        <div>
          <p v-if="eyebrow" class="eyebrow">{{ eyebrow }}</p>
          <h2 :id="titleId"><slot name="title">{{ title }}</slot></h2>
        </div>
        <div class="modal__header-actions" role="group" aria-label="Действия окна">
        <div v-if="$slots['header-actions']" class="modal__context-actions"><slot name="header-actions" /></div>
        <IconButton
          class="modal__close"
          icon="lucide:x"
          label="Закрыть окно"
          :tooltip="false"
          @click="requestClose"
        />
        </div>
      </header>
      <div class="modal__content">
      <slot />
      </div>
      </template>
      </div>
      <footer v-if="$slots.actions" class="modal__footer"><slot name="actions" /></footer></dialog>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import IconButton from '@/shared/ui/buttons/IconButton.vue'
import { useBottomSheet } from '@/shared/composables/useBottomSheet'
import { useModalScrollLock } from '@/shared/composables/useModalScrollLock'
import { onMounted, onBeforeUnmount, ref, useId } from 'vue'
const props = defineProps<{
  title: string
  eyebrow?: string
  compact?: boolean
  /** Широкая карточка (680px) — просмотр записи. */
  wide?: boolean
  beforeClose?: () => boolean
}>()
const emit = defineEmits<{
  close: []
}>()
const dialog = ref<HTMLDialogElement>()
const titleId = useId()
const dialogId = `modal-${useId()}`
const visible = ref(true)
let afterClose: (() => void) | undefined
let previousFocus: HTMLElement | null = null
function finish(callback?: () => void) {
  if (!visible.value) return
  afterClose = callback
  visible.value = false
}
defineExpose({ requestClose: () => requestClose(), finish })
const { dragging, closing, style, requestClose, onPointerDown, onPointerMove, onPointerUp, onPointerCancel } =
  useBottomSheet(dialog, () => finish(), () => props.beforeClose?.() ?? true)
useModalScrollLock()
onMounted(() => {
  previousFocus = document.activeElement as HTMLElement | null
  dialog.value?.showModal()
  // showModal отдаёт фокус первой кнопке, а Safari обводит её рамкой даже после касания.
  dialog.value?.focus({ preventScroll: true })
  // Capture the visible initial state before Vue removes the enter classes.
  if (dialog.value) getComputedStyle(dialog.value).opacity
  dialog.value?.addEventListener('aftertaste:close-modal', onCloseFromAction)
})
function onCloseFromAction(event: Event) {
  finish((event as CustomEvent<() => void>).detail)
}
onBeforeUnmount(() => dialog.value?.removeEventListener('aftertaste:close-modal', onCloseFromAction))
function finishClose(element: Element) {
  (element as HTMLDialogElement).close()
  afterClose?.()
  emit('close')
  const openDialogs = document.querySelectorAll('dialog[open]')
  const topDialog = openDialogs.item(openDialogs.length - 1)
  if (previousFocus?.isConnected && (!topDialog || topDialog.contains(previousFocus))) {
    previousFocus.focus({ preventScroll: true })
  }
}
// Нажатие, начатое внутри окна и отпущенное снаружи (выделение текста, сдвиг фото), его не закрывает.
const pressedOnBackdrop = ref(false)
function isBackdrop(event: MouseEvent) {
  if (!dialog.value || event.target !== dialog.value) return false
  const rect = dialog.value.getBoundingClientRect()
  return (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  )
}
function closeOnBackdrop(event: MouseEvent) {
  if (pressedOnBackdrop.value && isBackdrop(event)) requestClose()
}
</script>

<style scoped lang="scss" src="@/styles/ui/base-modal.scss"></style>
