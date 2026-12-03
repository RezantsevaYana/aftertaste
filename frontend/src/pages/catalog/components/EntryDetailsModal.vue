<template>
  <BaseModal
    ref="modal"
    :before-close="() => !savingVisibility"
    :title="entry.title"
    compact
    @close="emit('close')"
    >
    <template #header-actions>
      <CopyEntryLinkButton :entry-id="entry.id" />
      <IconButton icon="lucide:trash" label="Удалить запись" size="dense" tone="danger" tooltip :disabled="savingVisibility" @click="emit('requestDelete')" />
    </template>
    <template #title>
      <span class="detail-title">
        <span>{{ entry.title }}</span>
        <span v-if="!isPlan" class="detail-rating" :aria-label="`Оценка ${entry.rating} из ${RATING_MAX}`">
          <b class="detail-rating-value">{{ entry.rating }}</b><small>/ {{ RATING_MAX }}</small>
        </span>
      </span>
    </template>
    <div class="detail-meta">
      <span class="detail-tag"><BaseIcon icon="lucide:tag" />{{ entryTypeLabel }}</span>
      <span class="detail-tag"><BaseIcon icon="lucide:calendar-days" />{{ entryDate }}</span>
    </div>
    <dl v-if="entry.author || entry.director || entry.genre" class="detail-fields">
      <div v-if="entry.type === 'book' && entry.author"><dt>Автор</dt><dd>{{ entry.author }}</dd></div>
      <div v-if="entry.director"><dt>Режиссёр</dt><dd>{{ entry.director }}</dd></div>
      <div v-if="entry.genre"><dt>Жанр</dt><dd>{{ entry.genre }}</dd></div>
    </dl>
    <dl v-if="isMusicType(entry.type) && entry.artist" class="detail-fields">
      <div>
        <dt>Исполнитель</dt>
        <dd>{{ entry.artist }}</dd>
      </div>
    </dl>
    <dl
      v-if="entry.type === 'theatre' && (entry.theatreGenre || entry.venue)"
      class="detail-fields"
    >
      <div v-if="entry.theatreGenre">
        <dt>Жанр</dt>
        <dd>{{ theatreGenreLabel }}</dd>
      </div>
      <div v-if="entry.venue">
        <dt>Место просмотра</dt>
        <dd>{{ entry.venue }}</dd>
      </div>
    </dl>
    <PhotoGallery v-if="photos.length" :photos="photos" :label="entry.title" />
    <section class="detail-section">
      <h3>{{ isPlan ? 'Заметка' : 'Рецензия' }}</h3>
    <p class="detail-review">
      {{
        entry.review ||
        (isPlan ? 'Пока без заметки.' : 'Пока без рецензии.')
      }}
    </p>
    <div v-if="!isPlan" class="detail-visibility">
      <BaseSelect id="detail-review-visibility" :model-value="entry.reviewVisibility ?? 'inherit'" label="Кто видит рецензию" :options="visibilityOptions" :disabled="savingVisibility" @update:model-value="changeVisibility" />
      <p>Название и оценка доступны другим пользователям. Рецензия видна по выбранному правилу.</p>
    </div>
    </section>
    <dl v-if="entry.source" class="detail-fields"><div><dt>Источник</dt><dd>{{ entry.source.name }}</dd></div></dl>
    <section class="detail-social">
      <div class="detail-social-heading">
        <h3>С кем</h3>
        <BaseButton size="dense" variant="secondary" @click="companionsOpen = true">{{ companionNames ? 'Изменить' : 'Добавить' }}</BaseButton>
      </div>
      <p>{{ companionNames || 'Пока никого не отметила' }}</p>
      <small>{{ entry.status === 'plan' ? 'Личная пометка, видна только тебе' : 'Отмеченным друзьям придёт приглашение добавить впечатление' }}</small>
    </section>
    <div v-if="!isPlan" class="detail-share">
      <BaseButton size="dense" variant="secondary" @click="recommendOpen = true">Порекомендовать</BaseButton>
    </div>
    <template #actions>
    <div class="modal__actions">
      <BaseButton :variant="isPlan ? 'secondary' : 'primary'" @click="modal?.finish(() => emit('edit'))">Редактировать</BaseButton>
      <BaseButton v-if="isPlan" @click="modal?.finish(() => emit('complete', entry))">Завершить и оценить</BaseButton>
    </div>
    </template></BaseModal
  >
  <RecommendEntryModal v-if="recommendOpen" ref="recommendModal" :entry="entry" @close="recommendOpen = false" @sent="sent = true" />
  <EntryCompanionsModal v-if="companionsOpen" ref="companionsModal" :entry="entry" @close="companionsOpen = false" @saved="companionsSaved" />
  <BaseToast v-if="sent" message="Рекомендация отправлена" @close="sent = false" />
</template>

<script setup lang="ts">
import RecommendEntryModal from '@/pages/catalog/components/RecommendEntryModal.vue'
import EntryCompanionsModal from '@/pages/catalog/components/EntryCompanionsModal.vue'
import type { Companion } from '@/api/social'
import { BaseToast } from '@/shared/ui'
import { computed, ref } from 'vue'
import type { Entry } from '@/entities/entry'
import { getEntryPhotos, getEntryCategoryLabel, getCatalogCategory, theatreGenres, RATING_MAX, isPlannedEntry, isMusicType } from '@/entities/entry'
import { formatDate } from '@/shared/lib/date'
import { BaseModal, PhotoGallery } from '@/shared/ui'
import { BaseButton, BaseSelect, BaseIcon, IconButton } from '@/shared/ui'
import { usePreferencesStore } from '@/stores/preferences'
import { CopyEntryLinkButton } from '@/features/entry-sharing'
const modal = ref<InstanceType<typeof BaseModal>>()
const recommendOpen = ref(false), companionsOpen = ref(false), sent = ref(false)
const recommendModal = ref<InstanceType<typeof RecommendEntryModal>>()
const companionsModal = ref<InstanceType<typeof EntryCompanionsModal>>()
function companionsSaved(id: string, companions: Companion[]) { emit('companions', id, companions) }
async function canLeave() { return (await recommendModal.value?.canLeave() ?? true) && (await companionsModal.value?.canLeave() ?? true) }
defineExpose({ canLeave })
const props = defineProps<{
  entry: Entry
  savingVisibility?: boolean
}>()
const companionNames = computed(() => props.entry.companions?.map(person => person.name).join(', ') ?? '')
const isPlan = computed(() => isPlannedEntry(props.entry))
const photos = computed(() => getEntryPhotos(props.entry))
const entryDate = computed(() => {
  if (isPlan.value) return props.entry.plannedDate ? `План на ${formatDate(props.entry.plannedDate)}` : 'Без даты'
  const end = formatDate(props.entry.date ?? props.entry.month ?? '')
  return props.entry.dateStart && props.entry.dateStart !== props.entry.date
    ? `${formatDate(props.entry.dateStart)} — ${end}`
    : end
})
const emit = defineEmits<{
  close: []
  visibility: [value: 'inherit' | 'private' | 'friends']
  edit: []
  complete: [entry: Entry]
  companions: [entryId: string, companions: Companion[]]
  requestDelete: []
}>()

const preferences = usePreferencesStore()
const entryTypeLabel = computed(() => getEntryCategoryLabel(props.entry))
const visibilityOptions = computed(() => [
  { value: 'inherit', label: `Как в категории: ${preferences.reviewVisibility(getCatalogCategory(props.entry.type, props.entry.customCategoryId)) === 'private' ? 'только мне' : 'друзьям'}` },
  { value: 'private', label: 'Только мне' },
  { value: 'friends', label: 'Друзьям' },
])
function changeVisibility(value: string | undefined) {
  if (value === 'inherit' || value === 'private' || value === 'friends') emit('visibility', value)
}
const theatreGenreLabel = computed(() =>
  theatreGenres.find((genre) => genre.value === props.entry.theatreGenre)?.label,
)
</script>

<style scoped lang="scss" src="@/styles/catalog/entry-details-modal.scss"></style>
