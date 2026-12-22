<template>
  <BaseModal ref="modal" title="Документы обновились" compact :before-close="() => closing" @close="emit('close')">
    <p class="legal-renewal-text">{{ summary }} Чтобы продолжить, подтверди новую редакцию.</p>
    <LegalChecks
      v-model:terms="terms"
      v-model:consent="consent"
      :documents="documents"
      :terms-error="attempted && !terms ? 'Подтверди условия использования.' : ''"
      :consent-error="attempted && !consent ? 'Нужно отдельное согласие.' : ''"
      :disabled="saving"
    />
    <p v-if="error" class="legal-renewal-error" role="alert">{{ error }}</p>
    <template #actions>
      <div class="modal__actions">
        <BaseButton variant="secondary" :disabled="saving" @click="emit('logout')">Выйти</BaseButton>
        <BaseButton :loading="saving" loading-label="Сохраняем…" :disabled="!documents.length" @click="accept">Подтвердить</BaseButton>
      </div>
    </template>
  </BaseModal>
</template>
<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { acceptLegal, legalPayload, loadLegalDocuments, type LegalMetadata } from '@/api/legal'
import { BaseButton, BaseModal } from '@/shared/ui'
import LegalChecks from '@/features/legal-consent/LegalChecks.vue'

/**
 * Новая редакция условий или согласия: без подтверждения приложением не пользуются,
 * но выйти из аккаунта можно. Закрыть окно иначе нельзя.
 */
defineProps<{ summary: string }>()
const emit = defineEmits<{ close: []; accepted: []; logout: [] }>()
const modal = ref<InstanceType<typeof BaseModal>>()
const documents = ref<LegalMetadata[]>([])
const terms = ref(false), consent = ref(false), attempted = ref(false)
const saving = ref(false), closing = ref(false), error = ref('')
onMounted(async () => {
  try { documents.value = (await loadLegalDocuments()).documents }
  catch { error.value = 'Не удалось загрузить документы. Обнови страницу.' }
})
async function accept() {
  attempted.value = true
  if (!terms.value || !consent.value || saving.value) return
  saving.value = true
  error.value = ''
  try {
    await acceptLegal(legalPayload(documents.value, terms.value, consent.value))
    closing.value = true
    modal.value?.finish(() => emit('accepted'))
  } catch (cause) {
    // Документы успели смениться ещё раз — показываем свежие.
    error.value = cause instanceof Error ? cause.message : 'Не удалось сохранить подтверждение'
    documents.value = (await loadLegalDocuments().catch(() => ({ documents: documents.value }))).documents
    terms.value = consent.value = false
    attempted.value = false
  } finally {
    saving.value = false
  }
}

</script>
<style scoped lang="scss" src="@/styles/ui/legal-renewal-modal.scss"></style>
