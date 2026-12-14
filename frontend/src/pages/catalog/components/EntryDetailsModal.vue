<template>
  <BaseModal
    ref="modal"
    :before-close="() => !savingVisibility"
    :title="entry.title"
    :eyebrow="eyebrow"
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
    <template #subtitle>
      <p v-if="byline" class="detail-byline">{{ byline }}</p>
    </template>

    <div v-if="isPlan" class="detail-plan">
      <BaseIcon icon="lucide:bookmark" />
      <div>
        <strong>{{ entry.plannedDate ? `Хочу: ${formatDate(entry.plannedDate)}` : 'Когда захочется' }}</strong>
        <span v-if="entry.source">{{ entrySourceLabel(entry.source) }}</span>
      </div>
    </div>
    <div
      v-else
      class="detail-score"
      :class="{ 'detail-score--favorite': entry.rating === RATING_MAX, 'detail-score--low': entry.rating === 1 }"
      :aria-label="`Оценка ${entry.rating} из ${RATING_MAX}`"
      role="img"
    >
      <b aria-hidden="true">{{ entry.rating }}<small>/{{ RATING_MAX }}</small></b>
      <span aria-hidden="true">Оценка · {{ entryDate }}</span>
    </div>

    <section class="detail-review-block" :aria-label="isPlan ? 'Заметка' : 'Рецензия'">
      <h3 v-if="isPlan" class="detail-label">Заметка</h3>
      <p v-if="entry.review" class="detail-review">{{ entry.review }}</p>
      <div v-else class="detail-review-empty">
        <p>{{ isPlan ? 'Пока без заметки.' : 'Пока без рецензии. Пара строк — и через год вспомнишь, почему именно так.' }}</p>
        <BaseButton size="dense" variant="secondary" @click="modal?.finish(() => emit('edit'))"><BaseIcon icon="lucide:pen-line" />Написать</BaseButton>
      </div>
      <div v-if="!isPlan" class="detail-visibility">
        <BaseIcon icon="lucide:eye" />
        <span>Рецензию видят:</span>
        <BaseDropdown :label="`Кто видит рецензию: ${currentVisibility.label}`" :disabled="savingVisibility" align="start">
          <template #trigger>
            <span class="detail-visibility-value">{{ currentVisibility.label }}</span>
            <BaseIcon class="detail-visibility-chevron" icon="lucide:chevron-down" />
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
                <BaseIcon :icon="option.value === currentVisibility.value ? 'lucide:check' : 'lucide:eye'" :class="{ 'is-placeholder': option.value !== currentVisibility.value }" />{{ option.label }}
              </button>
            </div>
          </template>
        </BaseDropdown>
      </div>
    </section>

    <section class="detail-more" aria-label="Подробности">
      <dl v-if="facts.length" class="detail-fields">
        <div v-for="fact in facts" :key="fact.label"><dt>{{ fact.label }}</dt><dd>{{ fact.value }}</dd></div>
      </dl>
      <div class="detail-people">
        <span class="detail-label">С кем</span>
        <ul v-if="entry.companions?.length" class="detail-people-list">
          <li v-for="person in entry.companions" :key="person.name"><span aria-hidden="true">{{ initials(person.name) }}</span>{{ person.name }}</li>
        </ul>
        <span v-else class="detail-people-empty">Пока никого</span>
        <button type="button" class="detail-link" @click="companionsOpen = true">{{ entry.companions?.length ? 'Изменить' : 'Добавить' }}</button>
      </div>
    </section>

    <template #actions>
    <div class="modal__actions detail-actions">
      <BaseButton v-if="!isPlan" variant="secondary" @click="recommendOpen = true">Порекомендовать</BaseButton>
      <span v-else />
      <div class="detail-actions-main">
        <BaseButton :variant="isPlan ? 'secondary' : 'primary'" @click="modal?.finish(() => emit('edit'))">Редактировать</BaseButton>
        <BaseButton v-if="isPlan" @click="modal?.finish(() => emit('complete', entry))">Завершить и оценить</BaseButton>
      </div>
    </div>
    </template></BaseModal
  >
  <RecommendEntryModal v-if="recommendOpen" ref="recommendModal" :entry="entry" @close="recommendOpen = false" @sent="sent = $event" />
  <EntryCompanionsModal v-if="companionsOpen" ref="companionsModal" :entry="entry" @close="companionsOpen = false" @saved="companionsSaved" />
  <BaseToast v-if="sent" :message="sent > 1 ? `Совет отправлен · друзей: ${sent}` : 'Совет отправлен'" @close="sent = 0" />
  <BaseToast v-if="linkMessage" :message="linkMessage" @close="linkMessage = ''" />
</template>

<script setup lang="ts">
import RecommendEntryModal from '@/pages/catalog/components/RecommendEntryModal.vue'
import EntryCompanionsModal from '@/pages/catalog/components/EntryCompanionsModal.vue'
import type { Companion } from '@/api/social'
import { BaseToast } from '@/shared/ui'
import { computed, ref } from 'vue'
import type { Entry } from '@/entities/entry'
import { getEntryPhotos, getPrimaryPhoto, getEntryCategoryLabel, getCatalogCategory, theatreGenres, RATING_MAX, isPlannedEntry, isMusicType, EntryImage, entrySourceLabel, entrySourcePrefix, entrySourceName } from '@/entities/entry'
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
function companionsSaved(id: string, companions: Companion[]) { emit('companions', id, companions) }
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
const currentVisibility = computed(() =>
  visibilityOptions.value.find(option => option.value === (props.entry.reviewVisibility ?? 'inherit')) ?? visibilityOptions.value[0]!,
)
function changeVisibility(value: string | undefined) {
  if (value === 'inherit' || value === 'private' || value === 'friends') emit('visibility', value)
}
const theatreGenreLabel = computed(() =>
  theatreGenres.find((genre) => genre.value === props.entry.theatreGenre)?.label,
)
const eyebrow = computed(() => `${entryTypeLabel.value} · ${isPlan.value ? 'в планах' : entryDate.value}`)
const byline = computed(() => {
  const entry = props.entry
  const who = entry.type === 'book' ? entry.author : isMusicType(entry.type) ? entry.artist : entry.director
  return [who, entry.type === 'theatre' ? entry.venue : undefined].filter(Boolean).join(' · ')
})
const facts = computed(() => {
  const entry = props.entry
  const list: { label: string; value: string }[] = []
  if (entry.type === 'book' && entry.author) list.push({ label: 'Автор', value: entry.author })
  if (isMusicType(entry.type) && entry.artist) list.push({ label: 'Исполнитель', value: entry.artist })
  if (entry.director) list.push({ label: 'Режиссёр', value: entry.director })
  if (entry.genre) list.push({ label: 'Жанр', value: entry.genre })
  if (entry.type === 'theatre' && theatreGenreLabel.value) list.push({ label: 'Жанр', value: theatreGenreLabel.value })
  if (entry.type === 'theatre' && entry.venue) list.push({ label: 'Где', value: entry.venue })
  list.push({ label: isPlan.value ? 'Когда' : 'Дата', value: entryDate.value })
  if (entry.source && !isPlan.value) list.push({ label: entrySourcePrefix(entry.source), value: entrySourceName(entry.source) })
  return list
})
function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toUpperCase()).join('')
}
</script>

<style scoped lang="scss" src="@/styles/catalog/entry-details-modal.scss"></style>
