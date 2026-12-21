<template>
  <BaseModal ref="modal" title="Кадрирование" compact @close="emit('close')">
    <!-- Касания остаются внутри: иначе вместе с фото поехала бы и нижняя шторка. -->
    <div
      class="avatar-crop__stage"
      tabindex="0"
      role="group"
      aria-label="Область аватара. Двигай фото стрелками"
      @touchstart.stop
      @keydown="moveWithKeys"
    >
      <Cropper
        ref="cropper"
        class="avatar-crop__cropper"
        :src="src"
        :stencil-component="CircleStencil"
        :stencil-props="stencilProps"
        :stencil-size="stencilSize"
        :default-size="fullSize"
        :resize-image="{ adjustStencil: false }"
        :min-width="minCrop"
        :min-height="minCrop"
        :canvas="{ width: AVATAR_SIZE, height: AVATAR_SIZE, imageSmoothingQuality: 'high' }"
        :check-orientation="false"
        :transitions="false"
        :debounce="false"
        default-boundaries="fill"
        image-restriction="stencil"
        @ready="ready = true"
        @change="syncZoom"
      />
    </div>
    <label class="avatar-crop__zoom">
      <BaseIcon icon="lucide:zoom-out" />
      <input
        type="range"
        aria-label="Масштаб"
        min="1"
        :max="MAX_ZOOM"
        step="0.01"
        :value="zoom"
        :disabled="!ready"
        @input="setZoom"
      />
      <BaseIcon icon="lucide:zoom-in" />
    </label>
    <p v-if="error" class="avatar-crop__error" role="alert">{{ error }}</p>
    <template #actions>
      <div class="modal__actions">
        <BaseButton variant="secondary" @click="modal?.requestClose()">Отмена</BaseButton>
        <BaseButton :disabled="!ready" @click="apply">Готово</BaseButton>
      </div>
    </template>
  </BaseModal>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { CircleStencil, Cropper, type CropperResult } from 'vue-advanced-cropper'
import 'vue-advanced-cropper/dist/style.css'
import BaseButton from '@/shared/ui/buttons/BaseButton.vue'
import BaseIcon from '@/shared/ui/icons/BaseIcon.vue'
import BaseModal from './BaseModal.vue'

const AVATAR_SIZE = 256
const MAX_ZOOM = 4
const STAGE_PADDING = 32
const KEY_STEP = 0.03

const props = defineProps<{
  src: string
  /** Меньшая сторона исходного фото в пикселях. */
  shortSide: number
}>()
const emit = defineEmits<{
  close: []
  crop: [avatar: string]
}>()

const modal = ref<InstanceType<typeof BaseModal>>()
const cropper = ref<InstanceType<typeof Cropper>>()
const ready = ref(false)
const zoom = ref(1)
const error = ref('')

// Круг стоит на месте, двигается и масштабируется само фото.
const stencilProps = { handlers: {}, lines: {}, movable: false, resizable: false, aspectRatio: 1 }
const minCrop = computed(() => props.shortSide / MAX_ZOOM)

function stencilSize({ boundaries }: { boundaries: { width: number; height: number } }) {
  const size = Math.min(boundaries.width, boundaries.height) - STAGE_PADDING
  return { width: size, height: size }
}
function fullSize() {
  return { width: props.shortSide, height: props.shortSide }
}
function syncZoom({ coordinates }: CropperResult) {
  if (coordinates.width) zoom.value = Math.min(MAX_ZOOM, Math.max(1, props.shortSide / coordinates.width))
}
function setZoom(event: Event) {
  cropper.value?.zoom(Number((event.target as HTMLInputElement).value) / zoom.value)
}
function moveWithKeys(event: KeyboardEvent) {
  const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key]
  if (!direction || !ready.value) return
  event.preventDefault()
  const step = (props.shortSide / zoom.value) * KEY_STEP
  cropper.value?.move(direction[0]! * step, direction[1]! * step)
}
function apply() {
  const canvas = cropper.value?.getResult().canvas
  if (!canvas) {
    error.value = 'Не удалось обрезать фото. Попробуй ещё раз.'
    return
  }
  const avatar = canvas.toDataURL('image/webp', 0.85)
  modal.value?.finish(() => emit('crop', avatar))
}
</script>

<style scoped lang="scss" src="@/styles/ui/avatar-crop-modal.scss"></style>
