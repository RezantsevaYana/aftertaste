<template>
  <BaseModal ref="modal" title="Обратная связь" compact :before-close="() => !sending" @close="emit('close')">
    <form :id="formId" ref="form" class="feedback-form" novalidate :aria-busy="sending" @submit.prevent="send">
      <div class="feedback-kind">
        <SegmentedControl v-model="draft.kind" label="Тип сообщения" :options="kinds" :disabled="sending" />
        <small class="feedback-error" :role="kindError ? 'alert' : undefined">{{ kindError }}</small>
      </div>
      <BaseTextarea id="feedback-text" v-model="draft.text" :label="textLabel" :disabled="sending" :error="textError" />
      <div class="feedback-photos">
        <ul v-if="draft.photos.length">
          <li v-for="(photo, index) in draft.photos" :key="photo">
            <img :src="photo" :alt="`Скриншот ${index + 1}`" />
            <IconButton icon="lucide:x" :tooltip="false" :disabled="sending" :label="`Удалить скриншот ${index + 1}`" @click="draft.photos.splice(index, 1)" />
          </li>
        </ul>
        <label v-if="draft.photos.length < MAX_PHOTOS" class="feedback-photos__add">
          <BaseIcon icon="lucide:camera" />{{ reading ? 'Читаем…' : 'Добавить скриншот' }}
          <input type="file" multiple accept="image/jpeg,image/png,image/webp" :disabled="reading || sending" @change="addPhotos" />
        </label>
        <small class="feedback-error" :role="photoError ? 'alert' : undefined">{{ photoError }}</small>
      </div>
      <p v-if="error" class="feedback-error" role="alert">{{ error }}</p>
    </form>
    <template #actions><div class="modal__actions">
      <BaseButton variant="secondary" :disabled="sending" @click="modal?.requestClose()">Закрыть</BaseButton>
      <BaseButton type="submit" :form="formId" :disabled="reading" :loading="sending" loading-label="Отправляем…">Отправить</BaseButton>
    </div></template>
  </BaseModal>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, useId } from 'vue'
import useVuelidate from '@vuelidate/core'
import { maxLength, required } from '@vuelidate/validators'
import { sendFeedback, type FeedbackKind } from '@/api/feedback'
import { readCompressedImage } from '@/shared/lib/compressed-image'
import { BaseButton, BaseIcon, BaseModal, BaseTextarea, IconButton, SegmentedControl } from '@/shared/ui'
import type { FeedbackDraft } from './draft'

const MAX_PHOTOS = 3
const MAX_TEXT = 4000
const kinds: { value: FeedbackDraft['kind']; label: string }[] = [
  { value: 'bug', label: 'Баг' },
  { value: 'idea', label: 'Идея' },
]

// Черновик живёт снаружи: случайно закрытая форма не теряет текст.
const draft = defineModel<FeedbackDraft>({ required: true })
const emit = defineEmits<{
  close: []
  sent: []
}>()
const modal = ref<InstanceType<typeof BaseModal>>()
const form = ref<HTMLFormElement>()
const formId = useId()
const sending = ref(false)
const reading = ref(false)
const attempted = ref(false)
const error = ref('')
const photoError = ref('')
const v$ = useVuelidate({ kind: { required }, text: { required, maxLength: maxLength(MAX_TEXT) } }, draft)
const textLabel = computed(() =>
  draft.value.kind === 'bug' ? 'Что сломалось и где' : draft.value.kind === 'idea' ? 'Что добавить или улучшить' : 'Сообщение',
)
const kindError = computed(() => (attempted.value && v$.value.kind.$invalid ? 'Выбери, это баг или идея' : ''))
const textError = computed(() => {
  if (!attempted.value || !v$.value.text.$invalid) return ''
  return draft.value.text.trim() ? `Слишком длинно, максимум ${MAX_TEXT} символов` : 'Напиши пару слов'
})

async function addPhotos(event: Event) {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  if (!files.length || reading.value) return
  const free = MAX_PHOTOS - draft.value.photos.length
  photoError.value = files.length > free ? `Можно приложить до ${MAX_PHOTOS} скриншотов` : ''
  reading.value = true
  try {
    // По одному: несколько больших картинок сразу могут не поместиться в память телефона.
    for (const file of files.slice(0, free)) {
      const photo = await readCompressedImage(file)
      if (!draft.value.photos.includes(photo)) draft.value.photos.push(photo)
    }
  } catch {
    photoError.value = 'Не удалось прочитать картинку. Выбери JPG, PNG или WebP.'
  } finally {
    reading.value = false
    input.value = ''
  }
}

async function send() {
  if (sending.value || reading.value) return
  attempted.value = true
  error.value = ''
  if (!(await v$.value.$validate())) {
    await nextTick()
    form.value?.querySelector<HTMLElement>(kindError.value ? '[role="radio"]' : 'textarea')?.focus()
    return
  }
  sending.value = true
  try {
    await sendFeedback({ ...draft.value, kind: draft.value.kind as FeedbackKind, text: draft.value.text.trim() })
    modal.value?.finish(() => emit('sent'))
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Не удалось отправить. Попробуй ещё раз.'
  } finally {
    sending.value = false
  }
}
</script>

<style scoped lang="scss" src="@/styles/ui/feedback-modal.scss"></style>
