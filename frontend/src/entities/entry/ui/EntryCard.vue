<template>
  <article :id="`entry-${entry.id}`" class="entry-card" :class="cardClasses">
    <LazyImage
      v-if="coverPhoto"
      class="entry-photo"
      :src="coverPhoto"
      :alt="entry.title"
    ><template #fallback><EntryImage class="entry-photo-fallback" :type="entry.type" /></template></LazyImage>
    <EntryImage v-else class="entry-photo" :type="entry.type" />
    <div class="entry-body">
      <p class="entry-kind"><span class="entry-category">{{ categoryLabel }}</span><span v-if="genreLabel" class="entry-genre">{{ genreLabel }}</span></p>
      <div class="entry-line">
        <h3 class="entry-title">
          <button
            type="button"
            class="entry-open"
            :aria-label="`Открыть запись «${entry.title}»`"
            aria-haspopup="dialog"
            @click="emit('open', entry)"
          ><span class="entry-title-text">{{ entry.title }}</span></button>
        </h3>
        <span class="entry-leader" aria-hidden="true"></span>
      </div>
      <p v-if="creatorLabel" class="entry-by">{{ creatorLabel }}</p>
      <p v-if="plannedDateLabel" class="entry-by">{{ plannedDateLabel }}</p>
      <p v-if="monthLabel" class="entry-by">{{ monthLabel }}</p>
      <p v-if="sourceLabel" class="entry-source">{{ sourceLabel }}</p>
      <p v-if="note" class="entry-source">{{ note }}</p>
    </div>
    <!-- Справа: оценка сверху, действие (завершить план, взять в планы) — внизу. -->
    <div v-if="!isPlan || hasAction" class="entry-aside">
      <span v-if="!isPlan" class="entry-score" :aria-label="ratingLabel">{{ entry.rating }}<small aria-hidden="true">/{{ RATING_MAX }}</small></span>
      <div v-if="hasAction" class="entry-action">
        <BaseButton v-if="isPlan && !readonly" size="dense" :aria-label="completionActionLabel" @click="emit('complete', entry)"><BaseIcon icon="lucide:check" />Завершить и оценить</BaseButton>
        <slot name="actions" />
      </div>
    </div>
  </article>
</template>

<script setup lang="ts">
import { computed, useSlots } from 'vue'
import { getPrimaryPhoto } from '@/entities/entry/model/photos'
import EntryImage from '@/entities/entry/ui/EntryImage.vue'
import type { Entry } from '@/entities/entry/model/entry'
import { BaseButton, BaseIcon, LazyImage } from '@/shared/ui'
import { formatDate, formatMonth } from '@/shared/lib/date'
import { entrySourceLabel, getEntryCategoryLabel, getEntryPlaceLabel, getTheatreGenreLabel, isPlannedEntry, isMusicType } from '@/entities/entry/model/entry'
import { RATING_MAX } from '@/entities/entry/model/rating'

const props = defineProps<{
  entry: Entry
  readonly?: boolean
  /** Список без месяцев (сортировка по оценке): месяц пишем на карточке. */
  showMonth?: boolean
  /** Строка-пометка под источником, например «Тебя позвали вместе». */
  note?: string
}>()
const emit = defineEmits<{
  open: [entry: Entry]
  complete: [entry: Entry]
}>()

const sourceLabel = computed(() => props.entry.source ? entrySourceLabel(props.entry.source) : '')
const isPlan = computed(() => isPlannedEntry(props.entry))
const completionActionLabel = computed(() => `Завершить и оценить «${props.entry.title}»`)
const plannedDateLabel = computed(() => props.entry.plannedDate && isPlan.value ? formatDate(props.entry.plannedDate) : '')
const monthLabel = computed(() => props.showMonth && props.entry.month && !isPlan.value ? formatMonth(props.entry.month) : '')
const coverPhoto = computed(() => getPrimaryPhoto(props.entry))
const slots = useSlots()
const hasAction = computed(() => (isPlan.value && !props.readonly) || !!slots.actions)
// 10/10 — бордовая рамка, 1/10 — приглушённая карточка.
const cardClasses = computed(() => ({
  'entry-card--actionable': hasAction.value,
  'entry-card--favorite': props.entry.rating === RATING_MAX,
  'entry-card--low': props.entry.rating === 1,
  'entry-card--plan': isPlan.value,
  // Чужая запись: свои действия идут строкой под текстом, оценка остаётся у названия.
  'entry-card--row-actions': props.readonly && !!slots.actions,
}))
const ratingLabel = computed(() => `Оценка ${props.entry.rating} из ${RATING_MAX}`)
// Верхняя строка: категория тегом, рядом жанр обычным текстом.
const categoryLabel = computed(() => getEntryCategoryLabel(props.entry))
// У спектакля вместо жанра — опера, балет, мюзикл.
const genreLabel = computed(() => props.entry.type === 'theatre' ? getTheatreGenreLabel(props.entry) : props.entry.genre)
// Под названием: автор, исполнитель или режиссёр; если их нет — площадка.
const creatorLabel = computed(() => {
  const creator = props.entry.type === 'book' ? props.entry.author : isMusicType(props.entry.type) ? props.entry.artist : props.entry.director
  return creator || getEntryPlaceLabel(props.entry)
})
</script>

<style scoped lang="scss" src="@/styles/catalog/entry-card.scss"></style>
