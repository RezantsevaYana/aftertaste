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
import { markRecommendationKnown, type Recommendation } from '@/api/social'
import type { EntryDraft } from '@/entities/entry'
import { EntryFormModal } from '@/features/entry-form'
import { useWorkPrefill } from '@/pages/recommendations/composables/useWorkPrefill'
import { dismissModal } from '@/shared/lib/modal'

const props = defineProps<{ recommendation: Recommendation }>()
const emit = defineEmits<{ close: []; saved: [] }>()
const { suggestedCategory, createDraft, usesSourceCategory } = useWorkPrefill(
  () => props.recommendation.work,
)
const prefill = createDraft()
const saving = ref(false),
  error = ref('')
async function save(draft: EntryDraft) {
  if (saving.value) return
  saving.value = true
  error.value = ''
  try {
    await markRecommendationKnown(props.recommendation.id, {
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
