<template>
  <article class="companion-invitation">
    <button
      class="invitation-person"
      type="button"
      @click="emit('person', invitation.person.id)"
    >
      <UserAvatar
        :avatar="invitation.person.avatar"
        :first-name="invitation.person.firstName"
        :last-name="invitation.person.lastName"
      /><span>{{ senderName }}</span>
    </button>
    <p class="invitation-message">
      Тебя отметили в «С кем». Добавишь запись к себе, со своей оценкой?
    </p>
    <component
      :is="invitation.entryId ? 'button' : 'div'"
      class="invitation-work"
      :class="{ 'invitation-work--link': invitation.entryId }"
      v-bind="invitation.entryId ? { type: 'button', disabled: busy, 'aria-label': `Открыть запись «${invitation.work.title}»` } : {}"
      @click="invitation.entryId && view()"
    >
      <EntryImage :type="invitation.work.type" :photo="invitation.cover" />
      <div>
        <h2>{{ invitation.work.title }}</h2>
        <p>{{ opening ? 'Открываем…' : description }}</p>
      </div>
      <span v-if="invitation.entryId" class="invitation-open" aria-hidden="true">
        <span class="invitation-open-label">Посмотреть запись</span>
        <BaseIcon icon="lucide:chevron-right" />
      </span>
    </component>
    <div class="invitation-actions">
      <BaseButton size="compact" :disabled="busy || !!prefill" @click="open"
        >Добавить впечатление</BaseButton
      ><BaseButton
        variant="secondary"
        size="compact"
        :loading="dismissing"
        :disabled="saving || opening || !!prefill"
        @click="dismiss"
        >Отклонить</BaseButton
      >
    </div>
    <p v-if="error && !prefill" class="invitation-error" role="alert">
      {{ error }}
    </p>
    <SharedEntryDetails
      v-if="viewed"
      :entry="viewed"
      :busy="false"
      error=""
      @close="viewed = undefined"
    >
      <template #main-actions>
        <BaseButton @click="addFromDetails">Добавить впечатление</BaseButton>
      </template>
    </SharedEntryDetails>
    <EntryFormModal
      v-if="prefill"
      :prefill="prefill"
      :suggested-category="suggestedCategory"
      :saving="saving"
      :save-error="error"
      @save="save"
      @close="close"
    />
  </article>
</template>
<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import {
  acceptCompanionInvitation,
  dismissCompanionInvitation,
  loadEntryLink,
  type CompanionInvitation,
  type RemoteEntry,
} from '@/api/social'
import { SharedEntryDetails } from '@/features/entry-sharing'
import { personName } from '@/entities/person'
import { contentTypes, EntryImage, getEntryPhotos, getPrimaryPhoto, type EntryDraft } from '@/entities/entry'
import { EntryFormModal } from '@/features/entry-form'
import { BaseButton, BaseIcon } from '@/shared/ui'
import UserAvatar from '@/shared/ui/avatar/UserAvatar.vue'
import { useWorkPrefill } from '@/features/known-work'
import { dismissModal } from '@/shared/lib/modal'
const props = defineProps<{
  invitation: CompanionInvitation
}>()
const emit = defineEmits<{
  person: [id: string]
  changed: [saved: boolean]
  editing: [id: string, open: boolean]
}>()
const prefill = ref<EntryDraft>()
const saving = ref(false),
  dismissing = ref(false),
  error = ref('')
const viewed = ref<RemoteEntry>()
const opening = ref(false)
const busy = computed(() => saving.value || dismissing.value || opening.value)
/** Открывает запись отметившего в том же окне, что и в его коллекции. */
async function view() {
  if (!props.invitation.entryId || busy.value) return
  opening.value = true
  error.value = ''
  try {
    const link = await loadEntryLink(props.invitation.entryId)
    if (!link.owned) viewed.value = link.entry
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Не удалось открыть запись'
  } finally {
    opening.value = false
  }
}
async function addFromDetails() {
  await dismissModal(document.querySelector('dialog:has(.detail-actions)'))
  // Запись уже загружена — фото берём из неё, без второго запроса.
  await open()
  viewed.value = undefined
}
const senderName = computed(() => personName(props.invitation.person))
const description = computed(() =>
  [
    props.invitation.work.type === 'custom'
      ? props.invitation.work.customCategoryName
      : contentTypes.find((type) => type.value === props.invitation.work.type)
          ?.singular,
    props.invitation.work.author ||
      props.invitation.work.artist ||
      props.invitation.work.director,
  ]
    .filter(Boolean)
    .join(' · '),
)
const { suggestedCategory, createDraft, usesSourceCategory } = useWorkPrefill(
  () => props.invitation.work,
)
// Фото друга сразу в форме (2026-12-23): почти всегда их берут себе, лишние убирают там же.
// Читаются из его записи, как в окне просмотра; недоступна — форма без фото.
async function senderPhotos(): Promise<Pick<EntryDraft, 'photos' | 'primaryPhotoIndex'>> {
  let entry = viewed.value
  if (!entry && props.invitation.entryId) {
    opening.value = true
    try {
      const link = await loadEntryLink(props.invitation.entryId)
      if (!link.owned) entry = link.entry
    } catch {
      // Без фото — не повод не дать добавить впечатление.
    } finally {
      opening.value = false
    }
  }
  const photos = entry ? getEntryPhotos(entry) : []
  if (!entry || !photos.length) return { photos: [] }
  const primary = photos.indexOf(getPrimaryPhoto(entry) ?? '')
  return { photos, primaryPhotoIndex: Math.max(0, primary) }
}
async function open() {
  if (busy.value) return
  error.value = ''
  const work = props.invitation.work
  const photos = await senderPhotos()
  prefill.value = {
    ...createDraft(),
    ...photos,
    month: work.month,
    lectureFormat: work.lectureFormat ?? undefined,
    venue: work.venue ?? undefined,
    theatreGenre: work.theatreGenre ?? undefined,
    date: work.date ?? undefined,
    dateStart: work.dateStart ?? undefined,
  }
  emit('editing', props.invitation.id, true)
}
function close() {
  prefill.value = undefined
  emit('editing', props.invitation.id, false)
}
async function save(draft: EntryDraft) {
  if (saving.value) return
  saving.value = true
  error.value = ''
  try {
    await acceptCompanionInvitation(
      props.invitation.id,
      draft,
      usesSourceCategory(draft),
    )
    await dismissModal(document.querySelector('dialog:has(.entry-form)'))
    close()
    emit('changed', true)
  } catch (cause) {
    error.value =
      cause instanceof Error
        ? cause.message
        : 'Не удалось сохранить впечатление'
  } finally {
    saving.value = false
  }
}
async function dismiss() {
  if (dismissing.value) return
  dismissing.value = true
  error.value = ''
  emit('editing', props.invitation.id, true)
  try {
    await dismissCompanionInvitation(props.invitation.id)
    emit('changed', false)
  } catch (cause) {
    error.value =
      cause instanceof Error ? cause.message : 'Не удалось убрать приглашение'
  } finally {
    dismissing.value = false
    emit('editing', props.invitation.id, false)
  }
}
onBeforeUnmount(() => emit('editing', props.invitation.id, false))
</script>
<style
  scoped
  lang="scss"
  src="@/styles/social/companion-invitation.scss"
></style>
