<template>
  <EntryFormModal
    :prefill="prefill"
    heading="Уже знакомо"
    intro="Название уже заполнено. Выбери оценку и дату, когда это было."
    :suggested-category="suggestedCategory"
    :saving="saving"
    :save-error="error"
    @save="save"
    @close="emit('close')"
  />
</template>
<script setup lang="ts">
import { ref } from 'vue'
import type { Work } from '@/api/social'
import type { EntryDraft } from '@/entities/entry'
import { EntryFormModal } from '@/features/entry-form'
import { useWorkPrefill } from '@/features/known-work/useWorkPrefill'
import { dismissModal } from '@/shared/lib/modal'

/** Форма своего впечатления о чужом произведении; куда сохранять, решает вызывающий. */
const props = defineProps<{
  work: Work
  submit: (draft: EntryDraft & { useSourceCategory: boolean }) => Promise<unknown>
  /** Фото чужой записи: сразу в форме, лишние убирают там же (как в приглашении «С кем»). */
  photos?: Pick<EntryDraft, 'photos' | 'primaryPhotoIndex'>
}>()
const emit = defineEmits<{ close: []; saved: [] }>()
const { suggestedCategory, createDraft, usesSourceCategory } = useWorkPrefill(
  () => props.work,
)
const prefill: EntryDraft = { ...createDraft(), ...props.photos }
const saving = ref(false),
  error = ref('')
async function save(draft: EntryDraft) {
  if (saving.value) return
  saving.value = true
  error.value = ''
  try {
    await props.submit({
      ...draft,
      useSourceCategory: usesSourceCategory(draft),
    })
    await dismissModal(document.querySelector('dialog:has(.entry-form)'))
    emit('saved')
  } catch (cause) {
    error.value =
      cause instanceof Error ? cause.message : 'Не удалось сохранить впечатление'
  } finally {
    saving.value = false
  }
}
</script>
