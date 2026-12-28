<template>
  <SharedEntryDetails v-if="remote" :entry="remote.entry" :busy="copying" :error="error" @copy="copy" @close="emit('close')" />
  <BaseModal v-else ref="modal" :title="unavailable ? 'Запись недоступна' : 'Открываем запись'" compact @close="emit('close')">
    <div v-if="loading" class="entry-link-loading" role="status"><VinylLoader />Загружаем запись…</div>
    <p v-else-if="unavailable" class="entry-link-message">Она удалена или владелец ограничил просмотр.</p>
    <p v-else class="entry-link-message" role="alert">{{ error }}</p>
    <template #actions>
      <div class="modal__actions">
        <BaseButton variant="secondary" @click="modal?.requestClose()">Закрыть</BaseButton>
        <BaseButton v-if="!loading && !unavailable" @click="load">Попробовать снова</BaseButton>
      </div>
    </template>
  </BaseModal>
  <BaseToast v-if="message" :message="message" @close="message = ''" />
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { loadEntryLink, copyToPlans, type LinkedEntry } from '@/api/social'
import { ApiError } from '@/api/http'
import { useSocialStore } from '@/stores/social'
import { BaseModal, BaseButton, BaseToast, VinylLoader } from '@/shared/ui'
import SharedEntryDetails from '@/features/entry-sharing/SharedEntryDetails.vue'

const props = defineProps<{
  entryId: string
  openOwned: (id: string) => Promise<void>
}>()
const emit = defineEmits<{
  close: []
  owned: []
}>()
const modal = ref<InstanceType<typeof BaseModal>>()
const remote = ref<Extract<LinkedEntry, { owned: false }>>()
const loading = ref(true)
const unavailable = ref(false)
const copying = ref(false)
const error = ref('')
const message = ref('')
const social = useSocialStore()
let active = true
async function load() {
  loading.value = true
  error.value = ''
  try {
    const data = await loadEntryLink(props.entryId)
    if (!active) return
    if (data.owned) {
      await props.openOwned(data.entryId)
      emit('owned')
    } else remote.value = data
  } catch (cause) {
    unavailable.value = cause instanceof ApiError && [403, 404].includes(cause.status)
    error.value = 'Не удалось открыть запись. Проверь соединение и попробуй снова.'
  } finally { loading.value = false }
}
async function copy(withPhotos: boolean) {
  if (!remote.value || copying.value) return
  copying.value = true
  error.value = ''
  try {
    const result = await copyToPlans(remote.value.ownerId, remote.value.entry.id, withPhotos)
    await social.catalogChanged()
    // Сервер принял приглашение на эту запись — убираем его карточку из «Уведомлений».
    const invitation = remote.value.entry.invitation
    if (invitation) social.answer(invitation.id, false)
    message.value = result.created ? 'Добавлено в планы' : 'Эта запись уже есть в твоей коллекции'
  } catch (cause) { error.value = cause instanceof Error ? cause.message : 'Не удалось добавить в планы' }
  finally { copying.value = false }
}
onMounted(() => void load())
onBeforeUnmount(() => { active = false })
</script>

<style scoped lang="scss" src="@/styles/catalog/entry-link-dialog.scss"></style>
