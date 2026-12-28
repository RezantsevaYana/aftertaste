<template>
  <EntryDetails ref="modal" :entry="entry" :before-close="() => !busy" @close="emit('close')" @person="emit('person', $event)">
    <template #header-actions><CopyEntryLinkButton :entry-id="entry.id" /></template>
    <template #empty-review>
      <p v-if="!isPlan" class="detail-quiet">{{ entry.reviewHidden ? 'Рецензия скрыта владельцем.' : 'Пока без рецензии.' }}</p>
    </template>
    <!-- «С кем» у плана — приглашение, его видно и другим (только люди с аккаунтом). -->
    <template v-if="companions.length" #rows>
      <li class="detail-row">
        <BaseIcon icon="lucide:users-round" />
        <span class="detail-row-label">С кем</span>
        <!-- Имя — ссылка в профиль; себя открывать незачем. -->
        <span class="detail-row-value"><template v-for="(person, index) in companions" :key="person.userId ?? person.name"
          >{{ index ? ', ' : '' }}<span v-if="person.userId === auth.user?.id">{{ person.name }}</span
          ><button v-else type="button" class="detail-person" :disabled="busy" @click="modal?.openPerson(person.userId!)">{{ person.name }}</button></template
        ></span>
      </li>
    </template>
    <template v-if="ownStatus || invitationNote" #notice>
      <p v-if="ownStatus" class="detail-owned">
        <BaseIcon icon="lucide:circle-check" />
        {{ ownStatus === 'done' ? 'Уже в твоих впечатлениях' : 'Уже в твоих планах' }}
      </p>
      <!-- Приглашение на эту запись: кнопки окна на него и отвечают, отдельной карточки не нужно. -->
      <p v-else class="detail-owned">
        <BaseIcon icon="lucide:users-round" />
        {{ invitationNote }}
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
import { useAuthStore } from '@/stores/auth'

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
  /** Переход в профиль человека из «С кем»; окно уже закрыто. */
  person: [id: string]
}>()
const modal = ref<InstanceType<typeof EntryDetails>>()
const isPlan = computed(() => isPlannedEntry(props.entry))
// Сервер отдаёт только людей с аккаунтом.
const companions = computed(() => (props.entry.companions ?? []).filter(person => person.userId))
const auth = useAuthStore()
// Фото копируются вместе с записью; переключатель — для редкого «без фото».
const withPhotos = ref(true)
const slots = useSlots()
// Окно, открытое из самого приглашения (main-actions), об этом уже говорит.
const invitationNote = computed(() => {
  const invitation = props.entry.invitation
  if (!invitation || slots['main-actions']) return ''
  if (invitation.kind === 'plan') return 'Тебя позвали вместе. «В мои планы» примет приглашение.'
  return props.allowKnown
    ? 'Тебя отметили в «С кем». «Уже знакомо» добавит совместное впечатление.'
    : 'Тебя отметили в «С кем».'
})
// Только рядом с «В мои планы»: не когда запись уже есть и не при своём главном действии.
const canTakePhotos = computed(() =>
  !slots['main-actions'] && !props.ownStatus && getEntryPhotos(props.entry).length > 0,
)
</script>
<style scoped lang="scss" src="@/styles/catalog/entry-details-modal.scss"></style>
<style scoped lang="scss" src="@/styles/social/shared-entry-details.scss"></style>
