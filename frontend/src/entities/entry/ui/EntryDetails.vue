<template>
  <BaseModal
    ref="modal"
    :before-close="beforeClose"
    :title="entry.title"
    compact
    wide
    @close="emit('close')"
  >
    <template #cover>
      <!-- Большая обложка открывает тот же просмотр, что и миниатюры, — с главного фото. -->
      <button
        v-if="primaryPhoto"
        type="button"
        class="detail-cover detail-cover-open"
        aria-label="Рассмотреть фото"
        @click="gallery?.open(primaryIndex)"
      ><img :src="primaryPhoto" :alt="`${entry.title} — обложка`" /></button>
      <EntryImage v-else class="detail-cover" :type="entry.type" />
      <div v-if="photos.length" class="detail-cover-photos">
        <PhotoGallery ref="gallery" :photos="photos" :label="entry.title" />
        <span v-if="photos.length > 1" class="detail-cover-count">{{ photos.length }} фото</span>
      </div>
    </template>
    <template #header-actions><slot name="header-actions" /></template>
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

    <!-- Заметка под описанием — например, что эта запись уже есть у смотрящего. -->
    <slot name="notice" />

    <p v-if="isPlan" class="detail-want">
      <BaseIcon icon="lucide:bookmark" />{{ entry.plannedDate ? `${own ? 'Хочу' : 'В планах'}: ${formatDate(entry.plannedDate)}` : 'Когда захочется' }}
    </p>

    <section class="detail-text" :aria-label="isPlan ? 'Заметка' : 'Рецензия'">
      <EntryReview v-if="entry.review" :review="entry.review" />
      <slot v-else name="empty-review" />
    </section>

    <ul v-if="entry.source || $slots.rows" class="detail-rows" aria-label="Подробности">
      <li v-if="entry.source">
        <!-- От кого запись: имя ведёт в профиль, если аккаунт ещё есть. -->
        <button v-if="entry.source.userId" type="button" class="detail-row" @click="openPerson(entry.source.userId)">
          <BaseIcon icon="lucide:message-circle" />
          <span class="detail-row-label">{{ entrySourcePrefix(entry.source) }}</span>
          <span class="detail-row-value">{{ entrySourceName(entry.source) }}</span>
          <BaseIcon class="detail-row-chevron" icon="lucide:chevron-right" />
        </button>
        <span v-else class="detail-row">
          <BaseIcon icon="lucide:message-circle" />
          <span class="detail-row-label">{{ entrySourcePrefix(entry.source) }}</span>
          <span class="detail-row-value">{{ entrySourceName(entry.source) }}</span>
        </span>
      </li>
      <slot name="rows" />
    </ul>
    <slot />

    <template #actions><slot name="actions" /></template>
  </BaseModal>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Entry } from '@/entities/entry/model/entry'
import { entrySourceName, entrySourcePrefix, getEntryCategoryLabel, getEntryPlaceLabel, getTheatreGenreLabel, isMusicType, isPlannedEntry } from '@/entities/entry/model/entry'
import { getEntryPhotos, getPrimaryPhoto } from '@/entities/entry/model/photos'
import { RATING_MAX } from '@/entities/entry/model/rating'
import EntryImage from '@/entities/entry/ui/EntryImage.vue'
import EntryReview from '@/entities/entry/ui/EntryReview.vue'
import { formatDate } from '@/shared/lib/date'
import { BaseIcon, BaseModal, PhotoGallery } from '@/shared/ui'

/**
 * Окно записи — одно на свою и чужую: обложка, оценка, строка фактов, рецензия.
 * Действия, строки подробностей и кнопки в шапке передаёт тот, кто открывает.
 */
const props = defineProps<{
  entry: Entry
  /** Своя запись: план подписан «Хочу», а не «В планах». */
  own?: boolean
  beforeClose?: () => boolean
}>()
const emit = defineEmits<{
  close: []
  /** Переход в профиль человека: окно сначала закрывается. */
  person: [id: string]
}>()
const modal = ref<InstanceType<typeof BaseModal>>()
const openPerson = (id: string) => modal.value?.finish(() => emit('person', id))
defineExpose({
  finish: (action: () => void) => modal.value?.finish(action),
  openPerson,
  requestClose: () => modal.value?.requestClose(),
})

const isPlan = computed(() => isPlannedEntry(props.entry))
const photos = computed(() => getEntryPhotos(props.entry))
const primaryPhoto = computed(() => getPrimaryPhoto(props.entry))
const primaryIndex = computed(() => Math.max(0, photos.value.indexOf(primaryPhoto.value ?? '')))
const gallery = ref<InstanceType<typeof PhotoGallery>>()
const entryDate = computed(() => {
  const end = formatDate(props.entry.date ?? props.entry.month ?? '')
  return props.entry.dateStart && props.entry.dateStart !== props.entry.date
    ? `${formatDate(props.entry.dateStart)} — ${end}`
    : end
})
// Каждый факт — один раз: категория, жанр, кто, где и когда одной строкой.
const meta = computed(() => {
  const entry = props.entry
  const who = entry.type === 'book' ? entry.author : isMusicType(entry.type) ? entry.artist : entry.director
  const genre = entry.type === 'theatre' ? getTheatreGenreLabel(entry) : entry.genre
  return [
    getEntryCategoryLabel(entry), genre, who,
    getEntryPlaceLabel(entry),
    // Дата не рвётся между числом и месяцем.
    isPlan.value ? undefined : entryDate.value.split(' — ').map(date => date.replaceAll(' ', '\u00a0')).join(' — '),
  ].filter(Boolean).join(' · ')
})
</script>

<style scoped lang="scss" src="@/styles/catalog/entry-details-modal.scss"></style>
