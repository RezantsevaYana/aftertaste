<template>
  <div class="field field--validated photo-field" :class="{ 'field--invalid': error }" :aria-busy="busy">
    <div class="photo-field__head">
      <span class="field__label">Фото</span>
      <small v-if="photos.length">{{ photos.length }} из {{ MAX_PHOTOS }}<span class="photo-field__tip"> · нажми на фото, чтобы сделать его обложкой</span></small>
      <small v-else>необязательно · до {{ MAX_PHOTOS }} фото</small>
    </div>
    <div class="photo-field__body">
    <SmoothReveal :show="!photos.length">
    <div class="photo-cover">
      <slot name="placeholder" />
      <div class="photo-cover__overlay">
        <label class="photo-cover__add">
          <BaseIcon icon="lucide:camera" />{{ busy ? 'Читаем фото…' : 'Добавить свои фото' }}
          <input
            type="file"
            multiple
            :disabled="busy"
            :aria-invalid="!!error"
            :aria-describedby="error ? errorId : undefined"
            accept="image/jpeg,image/png,image/webp"
            aria-label="Добавить свои фото"
            @change="selectPhotos"
          />
        </label>
        <span>Пока фото нет — покажем обложку категории</span>
      </div>
    </div>
    </SmoothReveal>
    <SmoothReveal :show="!!photos.length">
    <TransitionGroup tag="ul" name="photo" class="photo-strip">
      <li v-for="(photo, index) in photos" :key="photo" class="photo-strip__item" :class="{ 'is-primary': index === primaryIndex }">
        <button
          type="button"
          class="photo-strip__pick"
          :disabled="busy"
          :aria-pressed="index === primaryIndex"
          :aria-label="index === primaryIndex ? `Фото ${index + 1} — обложка` : `Сделать фото ${index + 1} обложкой`"
          @click="primaryIndex = index"
        ><img :src="photo" alt="" /></button>
        <span v-if="index === primaryIndex" class="photo-strip__badge" aria-hidden="true">Обложка</span>
        <IconButton
          class="photo-strip__remove"
          icon="lucide:x"
          :disabled="busy"
          :label="`Удалить фото ${index + 1}`"
          @click="removePhoto(index)"
        />
      </li>
      <li v-if="photos.length < MAX_PHOTOS" key="add">
        <label class="photo-strip__add">
          <BaseIcon icon="lucide:plus" />{{ busy ? 'Читаем…' : 'Добавить' }}
          <input
            type="file"
            multiple
            :disabled="busy"
            :aria-invalid="!!error"
            :aria-describedby="error ? errorId : undefined"
            accept="image/jpeg,image/png,image/webp"
            aria-label="Добавить фото"
            @change="selectPhotos"
          />
        </label>
      </li>
    </TransitionGroup>
    </SmoothReveal>
    </div>
    <small v-if="error" :id="errorId" class="field__error" role="alert">{{ error }}</small>
    <span class="photo-upload__status" role="status">{{ busy ? 'Загрузка фотографий' : '' }}</span>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref, useId } from 'vue'
import BaseIcon from '@/shared/ui/icons/BaseIcon.vue'
import { readCompressedImage } from '@/shared/lib/compressed-image'
import IconButton from '@/shared/ui/buttons/IconButton.vue'
import SmoothReveal from '@/shared/ui/motion/SmoothReveal.vue'
const photos = defineModel<string[]>({ required: true })
const primaryIndex = defineModel<number>('primaryIndex', { required: true })
const error = ref('')
const busy = ref(false)
const errorId = useId()
const MAX_PHOTOS = 6
const emit = defineEmits<{
  busy: [value: boolean]
}>()
let disposed = false
onBeforeUnmount(() => { disposed = true })

function removePhoto(index: number) {
  photos.value = photos.value.filter((_, photoIndex) => photoIndex !== index)
  if (index === primaryIndex.value) primaryIndex.value = 0
  else if (index < primaryIndex.value) primaryIndex.value -= 1
}

async function selectPhotos(event: Event) {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  if (!files.length || busy.value) return
  error.value = ''
  if (photos.value.length + files.length > MAX_PHOTOS) {
    error.value = 'Можно добавить до 6 фотографий. Удали лишние или выбери меньше файлов.'
    input.value = ''
    return
  }
  busy.value = true
  emit('busy', true)
  try {
    const added: string[] = []
    let failed = 0
    // По одному: несколько больших фото сразу могут не поместиться в память телефона.
    for (const file of files) {
      try { added.push(await readCompressedImage(file)) } catch { failed++ }
    }
    if (disposed) return
    photos.value = [...new Set([...photos.value, ...added])]
    if (failed) error.value = `Не удалось открыть ${files.length > 1 ? `фото: ${failed} из ${files.length}` : 'фото'}. Подойдут JPG, PNG или WebP.`
  } finally {
    busy.value = false
    if (!disposed) emit('busy', false)
    input.value = ''
  }
}
</script>

<style scoped lang="scss" src="@/styles/ui/photo-input.scss"></style>
