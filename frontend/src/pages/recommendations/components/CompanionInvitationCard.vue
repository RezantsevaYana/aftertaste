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
      Тебя отметили в «С кем». Добавить совместное впечатление в свою коллекцию?
    </p>
    <div class="invitation-work">
      <EntryImage :type="invitation.work.type" />
      <div>
        <h2>{{ invitation.work.title }}</h2>
        <p>{{ description }}</p>
      </div>
    </div>
    <div class="invitation-actions">
      <BaseButton size="compact" :disabled="saving || !!prefill" @click="open"
        >Добавить впечатление</BaseButton
      ><BaseButton
        variant="secondary"
        size="compact"
        :loading="dismissing"
        :disabled="saving || !!prefill"
        @click="dismiss"
        >Отклонить</BaseButton
      >
    </div>
    <p v-if="error && !prefill" class="invitation-error" role="alert">
      {{ error }}
    </p>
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
import { createId } from '@/shared/lib/uuid'
import { computed, onBeforeUnmount, ref } from 'vue'
import {
  acceptCompanionInvitation,
  dismissCompanionInvitation,
  type CompanionInvitation,
} from '@/api/social'
import { personName } from '@/entities/person'
import { contentTypes, EntryImage, type EntryDraft } from '@/entities/entry'
import { EntryFormModal } from '@/features/entry-form'
import { BaseButton } from '@/shared/ui'
import UserAvatar from '@/shared/ui/avatar/UserAvatar.vue'
import { usePreferencesStore } from '@/stores/preferences'
import { dismissModal } from '@/shared/lib/modal'
const props = defineProps<{
  invitation: CompanionInvitation
}>()
const emit = defineEmits<{
  person: [id: string]
  changed: [saved: boolean]
  editing: [id: string, open: boolean]
}>()
const preferences = usePreferencesStore()
const prefill = ref<EntryDraft>()
const saving = ref(false),
  dismissing = ref(false),
  error = ref('')
const pendingCategoryId = createId()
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
const matchingCategory = computed(() =>
  preferences.categories.find(
    (category) =>
      category.custom &&
      category.name.normalize('NFKC').trim().toLocaleLowerCase('ru') ===
        props.invitation.work.customCategoryName
          ?.normalize('NFKC')
          .trim()
          .toLocaleLowerCase('ru'),
  ),
)
const suggestedCategory = computed(() =>
  props.invitation.work.type === 'custom' && !matchingCategory.value
    ? {
        id: pendingCategoryId,
        name: props.invitation.work.customCategoryName || 'Своя категория',
      }
    : undefined,
)
function open() {
  error.value = ''
  const work = props.invitation.work
  prefill.value = {
    type: work.type,
    title: work.title,
    status: 'done',
    rating: null,
    review: '',
    photos: [],
    month: work.month,
    author: work.author ?? undefined,
    artist: work.artist ?? undefined,
    director: work.director ?? undefined,
    genre: work.genre ?? undefined,
    lectureFormat: work.lectureFormat ?? undefined,
    venue: work.venue ?? undefined,
    theatreGenre: work.theatreGenre ?? undefined,
    date: work.date ?? undefined,
    dateStart: work.dateStart ?? undefined,
    customCategoryId:
      work.type === 'custom'
        ? (matchingCategory.value?.customCategoryId ?? pendingCategoryId)
        : undefined,
    reviewVisibility: 'inherit',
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
      draft.type === 'custom' && draft.customCategoryId === pendingCategoryId,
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
