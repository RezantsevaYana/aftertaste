<template>
  <div class="avatar-input" :aria-busy="busy">
    <button type="button" class="avatar-input__preview" :disabled="disabled || busy" :aria-label="model ? 'Заменить аватар' : 'Добавить аватар'" @click="fileInput?.click()">
      <UserAvatar :avatar="model" :first-name="firstName" :last-name="lastName" size="large" />
      <span class="avatar-input__camera"><BaseIcon icon="lucide:camera" /></span>
    </button>
    <div class="avatar-input__controls">
      <label class="avatar-input__label" :class="{ 'avatar-input__label--disabled': disabled || busy }">
        {{ busy ? 'Готовим фото…' : model ? 'Заменить аватар' : 'Добавить аватар' }}
        <input
          ref="fileInput"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          :disabled="disabled || busy"
          :aria-invalid="!!error"
          :aria-describedby="error ? errorId : hintId"
          @change="selectAvatar"
        />
      </label>
      <small :id="hintId">Необязательно · JPG, PNG, WebP до 2 МБ</small>
      <BaseButton v-if="model" variant="secondary" size="compact" :disabled="disabled || busy" @click="remove">Удалить аватар</BaseButton>
    </div>
    <p v-if="error" :id="errorId" class="avatar-input__error" role="alert">{{ error }}</p>
    <AvatarCropModal v-if="photo" :src="photo.src" :short-side="photo.shortSide" @crop="model = $event" @close="clearPhoto" />
  </div>
</template>

<script setup lang="ts">
import { defineAsyncComponent, onBeforeUnmount, ref, useId } from 'vue'
import BaseIcon from '@/shared/ui/icons/BaseIcon.vue'
import BaseButton from '@/shared/ui/buttons/BaseButton.vue'
import UserAvatar from '@/shared/ui/avatar/UserAvatar.vue'

// Кропер нужен редко, поэтому загружается вместе с первым выбранным фото.
const loadCropModal = () => import('@/shared/ui/modals/AvatarCropModal.vue')
const AvatarCropModal = defineAsyncComponent(loadCropModal)

const props = defineProps<{
  disabled?: boolean
  firstName?: string | null
  lastName?: string | null
}>()
const emit = defineEmits<{
  busy: [value: boolean]
}>()
const model = defineModel<string | null>({ default: null })
const busy = ref(false)
const fileInput = ref<HTMLInputElement>()
const error = ref('')
const errorId = useId()
const hintId = useId()
const photo = ref<{ src: string; shortSide: number }>()
let disposed = false
onBeforeUnmount(() => {
  disposed = true
  clearPhoto()
})

function clearPhoto() {
  if (photo.value) URL.revokeObjectURL(photo.value.src)
  photo.value = undefined
}

function remove() {
  model.value = null
  error.value = ''
}

async function selectAvatar(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file || props.disabled || busy.value) return
  error.value = ''
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
    error.value = 'Выбери JPG, PNG или WebP до 2 МБ.'
    input.value = ''
    return
  }
  busy.value = true
  emit('busy', true)
  const src = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = src
    await Promise.all([image.decode(), loadCropModal()])
    if (disposed) URL.revokeObjectURL(src)
    else photo.value = { src, shortSide: Math.min(image.naturalWidth, image.naturalHeight) }
  } catch {
    URL.revokeObjectURL(src)
    if (!disposed) error.value = 'Не удалось открыть изображение. Выбери другое фото.'
  } finally {
    busy.value = false
    if (!disposed) emit('busy', false)
    input.value = ''
  }
}
</script>

<style scoped lang="scss" src="@/styles/ui/avatar-input.scss"></style>
