<template>
  <BaseModal
    ref="modal"
    :before-close="() => !savingVisibility"
    :title="entry.title"
    compact
    wide
    @close="emit('close')"
    >
    <template #cover>
      <img v-if="primaryPhoto" class="detail-cover" :src="primaryPhoto" :alt="`${entry.title} — обложка`" />
      <EntryImage v-else class="detail-cover" :type="entry.type" />
      <div v-if="photos.length" class="detail-cover-photos">
        <PhotoGallery :photos="photos" :label="entry.title" />
        <span v-if="photos.length > 1" class="detail-cover-count">{{ photos.length }} фото</span>
      </div>
    </template>
    <template #header-actions>
      <span class="detail-desktop-actions">
        <CopyEntryLinkButton :entry-id="entry.id" />
        <IconButton icon="lucide:trash" label="Удалить запись" tone="danger" tooltip :disabled="savingVisibility" @click="emit('requestDelete')" />
      </span>
      <BaseDropdown class="detail-more-menu" label="Ещё: ссылка и удаление" :disabled="savingVisibility">
        <template #trigger><BaseIcon icon="lucide:ellipsis" /></template>
        <template #default="{ close }">
          <button type="button" @click="close(); copyLink()"><BaseIcon icon="lucide:copy" />Скопировать ссылку</button>
          <button type="button" class="detail-menu-danger" @click="close(); emit('requestDelete')"><BaseIcon icon="lucide:trash" />Удалить запись</button>
        </template>
      </BaseDropdown>
    </template>
    <template v-if="!isPlan" #title-aside>
      <p
        class="detail-score"
        :class="{ 'detail-score--favorite': entry.rating === RATING_MAX, 'detail-score--low': entry.rating === 1 }"
        :aria-label="`Оценка ${entry.rating} из ${RATING_MAX}`"
        role="img"
      >{{ entry.rating }}<small>/{{ RATING_MAX }}</small></p>
    </template>
    <template #subtitle>
      <p class="detail-meta">{{ meta }}</p>
    </template>

    <p v-if="isPlan" class="detail-want">
      <BaseIcon icon="lucide:bookmark" />{{ entry.plannedDate ? `Хочу: ${formatDate(entry.plannedDate)}` : 'Когда захочется' }}
    </p>

    <section class="detail-text" :aria-label="isPlan ? 'Заметка' : 'Рецензия'">
      <EntryReview v-if="entry.review" :review="entry.review" />
      <button v-else type="button" class="detail-write" @click="modal?.finish(() => emit('edit'))">
        <BaseIcon icon="lucide:pen-line" />{{ isPlan ? 'Добавить заметку' : 'Написать пару строк' }}
      </button>
    </section>

    <ul class="detail-rows" aria-label="Подробности">
      <li v-if="entry.source" class="detail-row">
        <BaseIcon icon="lucide:message-circle" />
        <span class="detail-row-label">{{ entrySourcePrefix(entry.source) }}</span>
        <span class="detail-row-value">{{ entrySourceName(entry.source) }}</span>
      </li>
      <li>
        <button type="button" class="detail-row" @click="companionsOpen = true">
          <BaseIcon icon="lucide:users-round" />
          <span class="detail-row-label">С кем</span>
          <span class="detail-row-value" :class="{ 'detail-row-value--add': !companionNames }">{{ companionNames || 'Добавить' }}</span>
          <BaseIcon class="detail-row-chevron" icon="lucide:chevron-right" />
        </button>
      </li>
      <li v-if="!isPlan && entry.review">
        <BaseDropdown class="detail-visibility" :label="`Рецензию видят: ${visibilityName}`" :disabled="savingVisibility">
          <template #trigger>
            <span class="detail-row">
              <BaseIcon icon="lucide:eye" />
              <span class="detail-row-label">Рецензию видят</span>
              <span class="detail-row-value">{{ visibilityName }}</span>
              <BaseIcon class="detail-row-chevron" icon="lucide:chevron-down" />
            </span>
          </template>
          <template #default="{ close }">
            <div class="detail-visibility-menu" role="group" aria-label="Кто видит рецензию">
              <button
                v-for="option in visibilityOptions"
                :key="option.value"
                type="button"
                :aria-pressed="option.value === currentVisibility.value"
                :aria-current="option.value === currentVisibility.value ? 'true' : undefined"
                @click="close(); changeVisibility(option.value)"
              >
                <BaseIcon icon="lucide:check" :class="{ 'is-placeholder': option.value !== currentVisibility.value }" />{{ option.label }}
              </button>
            </div>
          </template>
        </BaseDropdown>
      </li>
    </ul>

    <template #actions>
    <div class="modal__actions detail-actions">
      <BaseButton v-if="!isPlan" variant="secondary" @click="recommendOpen = true">Порекомендовать</BaseButton>
      <span v-else />
      <div class="detail-actions-main">
        <BaseButton :variant="isPlan ? 'secondary' : 'primary'" @click="modal?.finish(() => emit('edit'))">{{ isPlan ? 'Изменить' : 'Редактировать' }}</BaseButton>
        <BaseButton v-if="isPlan" @click="modal?.finish(() => emit('complete', entry))">Завершить и оценить</BaseButton>
      </div>
    </div>
    </template></BaseModal
  >
  <RecommendEntryModal v-if="recommendOpen" ref="recommendModal" :entry="entry" @close="recommendOpen = false" @sent="sent = $event" />
  <EntryCompanionsModal v-if="companionsOpen" ref="companionsModal" :entry-id="entry.id" :companions="entry.companions ?? []" :plan="isPlan" @close="companionsOpen = false" @saved="companionsSaved" />
  <BaseToast v-if="sent" :message="sent > 1 ? `Совет отправлен · друзей: ${sent}` : 'Совет отправлен'" @close="sent = 0" />
  <BaseToast v-if="linkMessage" :message="linkMessage" @close="linkMessage = ''" />
</template>

<script setup lang="ts">
import RecommendEntryModal from '@/pages/catalog/components/RecommendEntryModal.vue'
import EntryReview from '@/pages/catalog/components/EntryReview.vue'
import { EntryCompanionsModal } from '@/features/entry-companions'
import type { Companion } from '@/api/social'
import { BaseToast } from '@/shared/ui'
import { computed, ref } from 'vue'
import type { Entry } from '@/entities/entry'
import { getEntryPhotos, getPrimaryPhoto, getEntryCategoryLabel, getEntryPlaceLabel, getCatalogCategory, theatreGenres, RATING_MAX, isPlannedEntry, isMusicType, EntryImage, entrySourcePrefix, entrySourceName } from '@/entities/entry'
import { formatDate } from '@/shared/lib/date'
import { BaseModal, PhotoGallery } from '@/shared/ui'
import { BaseButton, BaseDropdown, BaseIcon, IconButton } from '@/shared/ui'
import { usePreferencesStore } from '@/stores/preferences'
import { CopyEntryLinkButton } from '@/features/entry-sharing'
import { copyEntryLink } from '@/shared/lib/entry-link'
const modal = ref<InstanceType<typeof BaseModal>>()
const recommendOpen = ref(false), companionsOpen = ref(false), sent = ref(0)
const linkMessage = ref('')
async function copyLink() {
  linkMessage.value = (await copyEntryLink(props.entry.id)).message
}
const recommendModal = ref<InstanceType<typeof RecommendEntryModal>>()
const companionsModal = ref<InstanceType<typeof EntryCompanionsModal>>()
function companionsSaved(companions: Companion[]) { emit('companions', props.entry.id, companions) }
async function canLeave() { return (await recommendModal.value?.canLeave() ?? true) && (await companionsModal.value?.canLeave() ?? true) }
defineExpose({ canLeave })
const props = defineProps<{
  entry: Entry
  savingVisibility?: boolean
}>()
const isPlan = computed(() => isPlannedEntry(props.entry))
const photos = computed(() => getEntryPhotos(props.entry))
const primaryPhoto = computed(() => getPrimaryPhoto(props.entry))
const entryDate = computed(() => {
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
const categoryVisibility = computed(() =>
  preferences.reviewVisibility(getCatalogCategory(props.entry.type, props.entry.customCategoryId)) === 'private' ? 'только я' : 'друзья')
const visibilityOptions = computed(() => [
  { value: 'inherit', label: `Как в категории: ${categoryVisibility.value}`, name: categoryVisibility.value },
  { value: 'private', label: 'Только я', name: 'только я' },
  { value: 'friends', label: 'Друзья', name: 'друзья' },
])
const currentVisibility = computed(() =>
  visibilityOptions.value.find(option => option.value === (props.entry.reviewVisibility ?? 'inherit')) ?? visibilityOptions.value[0]!,
)
const visibilityName = computed(() => {
  const name = currentVisibility.value.name
  return name[0]!.toUpperCase() + name.slice(1)
})
function changeVisibility(value: string | undefined) {
  if (value === 'inherit' || value === 'private' || value === 'friends') emit('visibility', value)
}
// «Спектакль · Театр» и «Спектакль · Другое» ничего не добавляют.
const theatreGenreLabel = computed(() =>
  theatreGenres.find(({ value }) => value === props.entry.theatreGenre && value !== 'theatre' && value !== 'other')?.label,
)
const companionNames = computed(() => (props.entry.companions ?? []).map(person => person.name).join(', '))
// Каждый факт — один раз: категория, жанр, кто, где и когда одной строкой.
const meta = computed(() => {
  const entry = props.entry
  const who = entry.type === 'book' ? entry.author : isMusicType(entry.type) ? entry.artist : entry.director
  const genre = entry.type === 'theatre' ? theatreGenreLabel.value : entry.genre
  return [
    entryTypeLabel.value, genre, who,
    getEntryPlaceLabel(entry),
    // Дата не рвётся между числом и месяцем.
    isPlan.value ? undefined : entryDate.value.split(' — ').map(date => date.replaceAll(' ', '\u00a0')).join(' — '),
  ].filter(Boolean).join(' · ')
})
</script>

<style scoped lang="scss" src="@/styles/catalog/entry-details-modal.scss"></style>
