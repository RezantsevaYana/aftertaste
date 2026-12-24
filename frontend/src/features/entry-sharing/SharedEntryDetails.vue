<template>
  <EntryDetails ref="modal" :entry="entry" :before-close="() => !busy" @close="emit('close')">
    <template #header-actions><CopyEntryLinkButton :entry-id="entry.id" /></template>
    <template #empty-review>
      <p v-if="!isPlan" class="detail-quiet">{{ entry.reviewHidden ? 'Рецензия скрыта владельцем.' : 'Пока без рецензии.' }}</p>
    </template>
    <!-- Реакции — последними, справа над кнопками. -->
    <template #bottom><EntryReactions :entry-id="entry.id" /></template>
    <template v-if="ownStatus" #notice>
      <p class="detail-owned">
        <BaseIcon icon="lucide:circle-check" />
        {{ ownStatus === 'done' ? 'Уже в твоих впечатлениях' : 'Уже в твоих планах' }}
      </p>
    </template>
    <div v-if="canTakePhotos" class="detail-take-photos">
      <span>Взять фото себе</span>
      <BaseSwitch v-model="withPhotos" label="Взять фото себе" :disabled="busy" />
    </div>
    <p v-if="error" role="alert" class="detail-error">{{ error }}</p>
    <template #actions>
      <div class="modal__actions detail-actions">
        <!-- На телефоне есть «Назад» на обложке: место отдаём действиям. -->
        <BaseButton :class="{ 'detail-close--optional': ownStatus !== 'done' || $slots['main-actions'] }" variant="secondary" :disabled="busy" @click="modal?.requestClose()">Закрыть</BaseButton>
        <!-- main-actions заменяет «Уже знакомо / В мои планы», когда у окна своё главное действие. -->
        <div v-if="$slots['main-actions']" class="detail-actions-main"><slot name="main-actions" /></div>
        <div v-else-if="ownStatus !== 'done'" class="detail-actions-main">
          <BaseButton v-if="allowKnown" :variant="ownStatus === 'plan' ? 'primary' : 'secondary'" :disabled="busy" @click="emit('known')">Уже знакомо</BaseButton>
          <BaseButton v-if="ownStatus !== 'plan'" :loading="busy" @click="emit('copy', canTakePhotos && withPhotos)">В мои планы</BaseButton>
        </div>
      </div>
    </template>
  </EntryDetails>
</template>
<script setup lang="ts">
import { computed, ref, useSlots } from 'vue'
import type { RemoteEntry } from '@/api/social'
import { EntryDetails, getEntryPhotos, isPlannedEntry } from '@/entities/entry'
import { BaseButton, BaseIcon } from '@/shared/ui'
import BaseSwitch from '@/shared/ui/form/BaseSwitch.vue'
import CopyEntryLinkButton from '@/features/entry-sharing/CopyEntryLinkButton.vue'
import { EntryReactions } from '@/features/entry-reactions'

/** Чужая запись в том же окне, что и своя; вместо правки — «В мои планы» и «Уже знакомо». */
const props = defineProps<{
  entry: RemoteEntry
  busy: boolean
  error: string
  /** Что из этого уже есть у смотрящего; без него — только «В мои планы». */
  ownStatus?: 'done' | 'plan' | null
  allowKnown?: boolean
}>()
const emit = defineEmits<{
  close: []
  /** withPhotos — «Взять фото себе»; по умолчанию включено. */
  copy: [withPhotos: boolean]
  known: []
}>()
const modal = ref<InstanceType<typeof EntryDetails>>()
const isPlan = computed(() => isPlannedEntry(props.entry))
// Фото копируются вместе с записью; переключатель — для редкого «без фото».
const withPhotos = ref(true)
const slots = useSlots()
// Только рядом с «В мои планы»: не когда запись уже есть и не при своём главном действии.
const canTakePhotos = computed(() =>
  !slots['main-actions'] && !props.ownStatus && getEntryPhotos(props.entry).length > 0,
)
</script>
<style scoped lang="scss" src="@/styles/catalog/entry-details-modal.scss"></style>
<style scoped lang="scss" src="@/styles/social/shared-entry-details.scss"></style>
