<template>
  <BaseModal
    ref="modal"
    :title="modalTitle"
    :before-close="confirmCloseIfChanged"
    @close="emit('close')"
    ><form
      :id="formId"
      ref="formElement"
      class="entry-form"
      novalidate
      @submit.prevent="submit"
    >
      <fieldset
        class="entry-form__fields"
        :disabled="saving"
        :aria-busy="saving"
      >
        <!-- Подсказка — только если её передали: совместному впечатлению она не нужна. -->
        <p v-if="prefill && intro" class="entry-form__completion">{{ intro }}</p>
        <p v-if="completing" class="entry-form__completion">
          Добавь оценку и дату — запись перейдёт во «Впечатления».
        </p>
        <SegmentedControl
          v-if="canSwitchStatus"
          v-model="status"
          label="Что добавляем"
          :options="statusOptions"
        />
        <PhotoInput
          v-model="photos"
          v-model:primary-index="primaryPhotoIndex"
          @busy="photoBusy = $event"
        ><template #placeholder><Transition name="cover-fade"><EntryImage :key="draft.type" :type="draft.type" /></Transition></template></PhotoInput>
        <BaseSelect
          id="entry-type"
          v-model="category"
          :error="fieldErrors.type"
          label="Тип контента"
          :options="categoryOptions"
        />
        <!-- Общие поля остаются на месте, остальные плавно раскрываются и сворачиваются. -->
        <div class="entry-form__category-fields">
          <SmoothReveal :show="isMusic">
            <BaseSelect
              id="entry-music-format"
              v-model="draft.type"
              :error="fieldErrors.type"
              label="Формат"
              :options="musicFormats"
            />
          </SmoothReveal>
          <SmoothReveal :show="isMusic">
            <AutocompleteInput
              id="entry-artist"
              v-model="draft.artist"
              :options="autocomplete.optionsFor('artist')"
              :loading="autocomplete.loadingFor('artist')"
              @search="autocomplete.search('artist', $event)"
              @select="autocomplete.select('artist', $event)"
              :error="fieldErrors.artist"
              label="Исполнитель"
              placeholder="Имя исполнителя или название группы"
              :required="!isPlan"
              :optional="isPlan"
              maxlength="200"
            />
          </SmoothReveal>
          <AutocompleteInput
            id="entry-title"
            v-model="draft.title"
            :options="autocomplete.optionsFor('title')"
            :loading="autocomplete.loadingFor('title')"
            @search="autocomplete.search('title', $event)"
            @select="autocomplete.select('title', $event)"
            :error="fieldErrors.title"
            :label="titleField.label"
            :placeholder="titleField.placeholder"
            required
            maxlength="200"
          />
          <SmoothReveal :show="hasDirector">
            <AutocompleteInput
              id="entry-director"
              v-model="draft.director"
              :options="autocomplete.optionsFor('director')"
              :loading="autocomplete.loadingFor('director')"
              @search="autocomplete.search('director', $event)"
              @select="autocomplete.select('director', $event)"
              :error="fieldErrors.director"
              label="Режиссёр"
              optional
              maxlength="200"
            />
          </SmoothReveal>
          <SmoothReveal :show="draft.type === 'book'">
            <AutocompleteInput
              id="entry-author"
              v-model="draft.author"
              :options="autocomplete.optionsFor('author')"
              :loading="autocomplete.loadingFor('author')"
              @search="autocomplete.search('author', $event)"
              @select="autocomplete.select('author', $event)"
              :error="fieldErrors.author"
              label="Автор"
              optional
              maxlength="200"
            />
          </SmoothReveal>
          <SmoothReveal :show="hasGenre">
            <BaseSelect
              id="entry-genre"
              v-model="draft.genre"
              :error="fieldErrors.genre"
              label="Жанр"
              optional
              :options="genreOptions"
              allow-custom
              clearable
              maxlength="200"
            />
          </SmoothReveal>
          <SmoothReveal :show="draft.type === 'theatre'">
            <BaseSelect
              id="entry-theatre-genre"
              v-model="theatreGenre"
              :error="fieldErrors.theatreGenre"
              label="Жанр"
              optional
              :options="theatreGenreOptions"
            />
          </SmoothReveal>
          <SmoothReveal :show="draft.type === 'lecture'">
            <SegmentedControl
              v-model="lectureFormat"
              label="Формат лекции"
              :options="lectureFormatOptions"
            />
          </SmoothReveal>
          <SmoothReveal :show="hasVenue">
            <AutocompleteInput
              id="entry-venue"
              v-model="draft.venue"
              :options="autocomplete.optionsFor('venue')"
              :loading="autocomplete.loadingFor('venue')"
              @search="autocomplete.search('venue', $event)"
              @select="autocomplete.select('venue', $event)"
              :error="fieldErrors.venue"
              :label="venueField.label"
              optional
              :placeholder="venueField.placeholder"
              maxlength="200"
            />
          </SmoothReveal>
        </div>
        <SmoothReveal :show="!isPlan">
          <RatingInput
            v-model="rating"
            :error="fieldErrors.rating"
            :min="RATING_MIN"
            :max="RATING_MAX"
          />
        </SmoothReveal>
        <BaseTextarea
          id="entry-review"
          v-model="draft.review"
          :error="fieldErrors.review"
          :label="isPlan ? 'Заметка' : 'Рецензия'"
          optional
          :placeholder="
            isPlan
              ? 'Почему хочется вернуться к этому?'
              : 'Что понравилось, а что нет? Чем запомнилось?'
          "
          maxlength="10000"
        />
        <div class="entry-form__pair" :class="{ 'entry-form__pair--single': isPlan }">
        <!-- В плане рецензии нет: колонка сжимается, дата занимает всю строку. -->
        <div class="entry-form__visibility" :inert="isPlan" :aria-hidden="isPlan">
          <BaseSelect
            id="entry-review-visibility"
            v-model="draft.reviewVisibility"
            label="Кто видит рецензию"
            :options="visibilityOptions"
          />
        </div>
        <DatePicker
          id="entry-date"
          v-model="selectedDate"
          :range="isDateRange"
          :error="fieldErrors.month"
          :label="monthLabel"
          optional
          min="1900-01-01"
          :max="maxDate"
        />
        </div>
        <CompanionsField v-if="withCompanions" v-model="companions" :plan="isPlan" />
      </fieldset>
      <SmoothReveal :show="!!saveError">
        <p class="entry-form__save-error" role="alert">{{ saveError }}</p>
      </SmoothReveal>
    </form>
    <template #actions>
      <div class="modal__actions">
        <BaseButton
          variant="secondary"
          :disabled="saving"
          @click="requestCancel"
          >Отмена
        </BaseButton>
        <BaseButton
          type="submit"
          :form="formId"
          :disabled="photoBusy"
          :loading="saving || validating || photoBusy"
          :loading-label="photoBusy ? 'Читаем фото…' : 'Сохраняем…'"
        >
          {{
            photoBusy
              ? 'Читаем фото…'
              : completing || prefill
                ? 'Сохранить впечатление'
                : entry
                  ? 'Сохранить изменения'
                  : isPlan
                    ? 'Добавить в планы'
                    : 'Сохранить'
          }}
        </BaseButton>
      </div>
    </template></BaseModal
  >
  <ConfirmationModal
    v-if="closeConfirmationOpen"
    title="Закрыть без сохранения?"
    message="В форме есть несохранённые изменения. Если закрыть её, они пропадут."
    confirm-label="Закрыть без сохранения"
    cancel-label="Продолжить редактирование"
    @close="closeConfirmationOpen = false"
    @confirm="discardChanges"
  />
</template>

<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch, useId } from 'vue'
import { useVuelidate } from '@vuelidate/core'
import { helpers, maxLength } from '@vuelidate/validators'
import type {
  ContentType,
  Entry,
  EntryDraft,
  TheatreGenre,
  LectureFormat,
  EntryStatus,
  CatalogCategory,
} from '@/entities/entry'
import {
  getEntryPhotos,
  contentTypes,
  theatreGenres,
  lectureFormats,
  supportsVenue,
  supportsGenre,
  getGenreOptions,
  isMusicType,
  catalogCategories,
  musicFormats,
  getCatalogCategory,
  getTypeForCategory,
  RATING_MIN,
  RATING_MAX,
  RATING_DEFAULT,
  EntryImage,
} from '@/entities/entry'
import { CompanionsField } from '@/features/entry-companions'
import { useEntryAutocomplete } from '@/features/entry-form/useEntryAutocomplete'
import { usePreferencesStore } from '@/stores/preferences'
import { dismissModal } from '@/shared/lib/modal'
import { currentMonth, currentDate, isCalendarDate } from '@/shared/lib/date'
import { BaseModal, ConfirmationModal } from '@/shared/ui'
import { AutocompleteInput } from '@/shared/ui'
import { BaseSelect } from '@/shared/ui'
import { BaseTextarea } from '@/shared/ui'
import { BaseButton } from '@/shared/ui'
import { RatingInput } from '@/shared/ui'
import { PhotoInput, DatePicker, SegmentedControl, SmoothReveal } from '@/shared/ui'
const modal = ref<InstanceType<typeof BaseModal>>()
const props = defineProps<{
  entry?: Entry
  prefill?: EntryDraft
  /** Заголовок предзаполненной формы (по умолчанию — совместное впечатление) и пояснение под ним, если нужно. */
  heading?: string
  intro?: string
  suggestedCategory?: { id: string; name: string }
  saveError?: string
  initialType?: ContentType
  initialStatus?: EntryStatus
  initialCustomCategoryId?: string
  completing?: boolean
  genreSuggestions?: Partial<Record<ContentType, string[]>>
  saving?: boolean
  /** Показывать «С кем». Список приходит в save, сохраняет его владелец формы. */
  withCompanions?: boolean
}>()
const emit = defineEmits<{
  close: []
  save: [draft: EntryDraft]
}>()
const preferences = usePreferencesStore()
const draft = reactive<EntryDraft>(
  props.entry
    ? { ...props.entry }
    : props.prefill
      ? { ...props.prefill }
      : {
          // «custom» без своей категории — «ещё не выбрано»: форма нейтральна и без выбора не сохранится.
          type: props.initialType ?? 'custom',
          customCategoryId: props.initialCustomCategoryId,
          reviewVisibility: 'inherit',
          title: '',
          rating: RATING_DEFAULT,
          review: '',
          month: currentMonth(),
        },
)
const lastMusicType = ref<ContentType>(
  isMusicType(draft.type) ? draft.type : 'song',
)
const categoryChosen = computed(
  () => draft.type !== 'custom' || !!draft.customCategoryId,
)
const category = computed<CatalogCategory | ''>({
  get: () =>
    categoryChosen.value
      ? getCatalogCategory(draft.type, draft.customCategoryId)
      : '',
  set: (value) => {
    if (!value) return
    if (isMusicType(draft.type)) lastMusicType.value = draft.type
    draft.customCategoryId = value.startsWith('custom:')
      ? value.slice(7)
      : undefined
    draft.type =
      value === 'music' ? lastMusicType.value : getTypeForCategory(value)
  },
})
const categoryOptions = computed(() => {
  const options = preferences.ready
    ? [...preferences.categoryOptions]
    : [...catalogCategories]
  if (
    categoryChosen.value &&
    !options.some((option) => option.value === category.value)
  ) {
    const current = preferences.categories.find(
      (item) => item.key === category.value,
    )
    if (current) options.push({ value: current.key, label: current.name })
    else if (
      props.suggestedCategory &&
      category.value === `custom:${props.suggestedCategory.id}`
    )
      options.push({
        value: `custom:${props.suggestedCategory.id}`,
        label: `${props.suggestedCategory.name} (создастся)`,
      })
  }
  return options
})
const visibilityOptions = computed(() => [
  {
    value: 'inherit',
    label: category.value
      ? `Как в категории: ${preferences.reviewVisibility(category.value) === 'private' ? 'только мне' : preferences.audience.dative}`
      : 'Как в категории',
  },
  { value: 'private', label: 'Только мне' },
  { value: 'friends', label: capitalize(preferences.audience.dative) },
])
const capitalize = (text: string) => text[0]!.toUpperCase() + text.slice(1)
const isMusic = computed(() => isMusicType(draft.type))
const hasDirector = computed(() =>
  ['film', 'series', 'theatre'].includes(draft.type),
)
const hasGenre = computed(
  () => categoryChosen.value && supportsGenre(draft.type),
)
const genreOptions = computed(() => {
  const suggestions = props.genreSuggestions ?? {}
  const savedGenres = isMusic.value
    ? [...(suggestions.song ?? []), ...(suggestions.album ?? [])]
    : suggestions[draft.type]
  return getGenreOptions(draft.type, savedGenres)
})
const photos = ref([...getEntryPhotos(draft)])
const primaryPhotoIndex = ref(draft.primaryPhotoIndex ?? 0)
// Подсказки названий, режиссёров, авторов, исполнителей и мест. Подставленное из каталога
// заполняет только пустые поля этой категории, жанр приводится к пресету формы.
const autocomplete = useEntryAutocomplete(draft, {
  applies: (field) =>
    field === 'title' ||
    (field === 'director' && hasDirector.value) ||
    (field === 'author' && draft.type === 'book') ||
    (field === 'artist' && isMusic.value) ||
    (field === 'genre' && hasGenre.value),
  normalizeGenre: (genre) =>
    genreOptions.value.find(
      (option) =>
        option.value.toLocaleLowerCase('ru') === genre.toLocaleLowerCase('ru'),
    )?.value ?? genre,
  photos,
})
watch(
  () => draft.type,
  (type, previousType) => {
    if (!isMusicType(type) || !isMusicType(previousType))
      draft.genre = undefined
  },
)
// Новую запись можно переключить между «Впечатлением» и «Планом» прямо в форме
// (макет S23); у существующей записи и при завершении плана статус задан.
const canSwitchStatus = !props.entry && !props.prefill && !props.completing
const status = ref<EntryStatus>(
  props.completing ? 'done' : (props.entry?.status ?? props.initialStatus ?? 'done'),
)
const statusOptions: { value: EntryStatus; label: string }[] = [
  { value: 'done', label: 'Впечатление' },
  { value: 'plan', label: 'План' },
]
const isPlan = computed(() => status.value === 'plan')
const modalTitle = computed(() =>
  props.prefill
    ? (props.heading ?? 'Совместное впечатление')
    : props.completing
      ? 'Как впечатления?'
      : props.entry
        ? 'Редактировать запись'
        : 'Новая запись',
)
// Новая запись начинается без оценки: пластинку выбирают сами.
const rating = ref(
  props.completing || props.prefill || !props.entry
    ? 0
    : (props.entry.rating ?? RATING_DEFAULT),
)
const isDateRange = computed(
  () => !isPlan.value && (draft.type === 'book' || draft.type === 'series'),
)
const initialDate = props.completing
  ? currentDate()
  : isPlan.value
    ? (props.entry?.plannedDate ?? '')
    : props.entry
      // Своё впечатление без даты так и остаётся без даты — сегодняшний день не подставляем.
      ? (props.entry.date ?? props.entry.month ?? '')
      : (props.prefill?.date ?? props.prefill?.month ?? currentDate())
const selectedDate = ref<string | string[]>(
  isDateRange.value && initialDate.length === 10
    ? [
        props.entry?.dateStart ?? props.prefill?.dateStart ?? initialDate,
        initialDate,
      ]
    : initialDate,
)
const endDate = computed(() =>
  Array.isArray(selectedDate.value)
    ? (selectedDate.value[1] ?? '')
    : selectedDate.value,
)
watch(isDateRange, (range) => {
  const value = selectedDate.value
  if (range && typeof value === 'string' && isCalendarDate(value)) {
    selectedDate.value = [value, value]
  } else if (!range && Array.isArray(value)) {
    selectedDate.value = value[1] ?? value[0] ?? ''
  }
})
watch(status, (value) => {
  validation.value.$reset()
  selectedDate.value = value === 'plan'
    ? ''
    : isDateRange.value ? [currentDate(), currentDate()] : currentDate()
})
// Впечатление — о том, что уже было; вперёд ставят только планы.
const maxDate = computed(() => isPlan.value ? '2100-12-31' : currentDate())
const companions = ref([...(props.entry?.companions ?? [])])
const photoBusy = ref(false)
const validating = ref(false)
const monthLabel = computed(() => {
  if (isPlan.value) return 'Когда хочу'
  if (draft.type === 'book') return 'Период чтения'
  if (draft.type === 'series') return 'Период просмотра'
  if (draft.type === 'lecture') return 'Дата лекции'
  if (['theatre', 'exhibition', 'concert'].includes(draft.type))
    return 'Дата посещения'
  if (draft.type === 'custom') return 'Когда это было'
  if (isMusic.value || draft.type === 'podcast') return 'Дата прослушивания'
  return 'Дата просмотра'
})
const titleField = computed(() => {
  switch (draft.type) {
    case 'concert':
      return {
        label: 'Название концерта',
        placeholder: 'Концерт или выступление',
      }
    case 'podcast':
      return { label: 'Название подкаста', placeholder: 'Подкаст или выпуск' }
    case 'lecture':
      return {
        label: 'Название лекции',
        placeholder: 'Тема или название лекции',
      }
    case 'custom':
      return { label: 'Название', placeholder: 'Что хочется сохранить?' }
    case 'song':
      return { label: 'Название трека', placeholder: 'Например, «Кукушка»' }
    case 'album':
      return { label: 'Название альбома', placeholder: 'Например, «Кино»' }
    case 'exhibition':
      return {
        label: 'Название',
        placeholder: 'Выставка или музей',
      }
    default:
      return { label: 'Название', placeholder: 'Например, «Бойцовский клуб»' }
  }
})
const theatreGenre = ref<TheatreGenre | ''>(
  props.entry?.theatreGenre ?? props.prefill?.theatreGenre ?? '',
)
// Новая лекция — офлайн; у старой записи без формата ничего не выбираем за человека.
const lectureFormat = ref<LectureFormat | ''>(
  props.entry || props.prefill
    ? (props.entry?.lectureFormat ?? props.prefill?.lectureFormat ?? '')
    : 'offline',
)
const lectureFormatOptions: { value: LectureFormat | ''; label: string }[] = [
  ...lectureFormats,
]
// У лекции место появляется только в офлайне.
const hasVenue = computed(
  () =>
    supportsVenue(draft.type) &&
    (draft.type !== 'lecture' || lectureFormat.value === 'offline'),
)
const venueField = computed(() => {
  switch (draft.type) {
    case 'exhibition':
      return { label: 'Место', placeholder: 'Музей, галерея или город' }
    case 'concert':
      return { label: 'Место', placeholder: 'Клуб, зал или площадка' }
    case 'lecture':
      return { label: 'Место', placeholder: 'Лекторий, вуз или площадка' }
    default:
      return { label: 'Место', placeholder: 'Название театра или площадки' }
  }
})
const closeConfirmationOpen = ref(false)
// Сравниваем значения, а не факт касания полей: возврат исходных данных снимает предупреждение.
const formSnapshot = computed(() =>
  JSON.stringify({
    status: status.value,
    type: draft.type,
    customCategoryId: draft.customCategoryId,
    reviewVisibility: draft.reviewVisibility ?? 'inherit',
    title: draft.title,
    artist: draft.artist ?? '',
    author: draft.author ?? '',
    director: draft.director ?? '',
    genre: draft.genre ?? '',
    venue: draft.venue ?? '',
    rating: rating.value,
    review: draft.review,
    companions: companions.value,
    date: selectedDate.value,
    theatreGenre: theatreGenre.value,
    lectureFormat: lectureFormat.value,
    photos: photos.value,
    primaryPhotoIndex: photos.value.length ? primaryPhotoIndex.value : 0,
  }),
)
const initialSnapshot = formSnapshot.value
const hasChanges = computed(() => formSnapshot.value !== initialSnapshot)

function confirmCloseIfChanged() {
  if (props.saving || validating.value) return false
  if (!hasChanges.value && !photoBusy.value) return true
  closeConfirmationOpen.value = true
  return false
}
async function discardChanges() {
  await dismissModal(
    Array.from(document.querySelectorAll<HTMLDialogElement>('dialog[open]')).at(
      -1,
    ) ?? null,
  )
  modal.value?.finish()
}
function requestCancel() {
  modal.value?.requestClose()
}

const theatreGenreOptions = [
  { value: '', label: 'Не выбран' },
  ...theatreGenres,
]
const formId = `entry-form-${useId()}`
const formElement = ref<HTMLFormElement>()
const nonBlank = (value: unknown) =>
  typeof value === 'string' && value.trim().length > 0
const shortText = helpers.withMessage('Не больше 200 символов.', maxLength(200))
const rules = computed(() => ({
  type: {
    category: helpers.withMessage(
      'Выбери тип контента.',
      (value: unknown) =>
        contentTypes.some((type) => type.value === value) &&
        (value !== 'custom' || !!draft.customCategoryId),
    ),
  },
  title: {
    required: helpers.withMessage('Укажи название.', nonBlank),
    maxLength: shortText,
  },
  artist: isMusic.value
    ? {
        ...(isPlan.value
          ? {}
          : { required: helpers.withMessage('Укажи исполнителя.', nonBlank) }),
        maxLength: shortText,
      }
    : {},
  author: draft.type === 'book' ? { maxLength: shortText } : {},
  director: hasDirector.value ? { maxLength: shortText } : {},
  genre: hasGenre.value ? { maxLength: shortText } : {},
  venue: hasVenue.value ? { maxLength: shortText } : {},
  theatreGenre:
    draft.type === 'theatre'
      ? {
          genre: helpers.withMessage(
            'Выбери жанр из списка.',
            (value: unknown) =>
              value === '' ||
              theatreGenres.some((genre) => genre.value === value),
          ),
        }
      : {},
  rating: isPlan.value
    ? {}
    : {
        range: helpers.withMessage(
          'Выбери оценку.',
          (value: number) =>
            Number.isInteger(value) &&
            value >= RATING_MIN &&
            value <= RATING_MAX,
        ),
      },
  review: {
    maxLength: helpers.withMessage(
      'Не больше 10 000 символов.',
      maxLength(10000),
    ),
  },
  // Дата впечатления необязательна: «смотрел, но не помню когда» — стереть крестиком (2026-12-24).
  month: {
    past: helpers.withMessage(
      'Дата ещё не наступила. Выбери сегодня или раньше.',
      () => {
        const today = currentDate()
        return isPlan.value || !endDate.value || endDate.value <= today.slice(0, endDate.value.length)
      },
    ),
    format: helpers.withMessage(
      'Выбери дату или полный период от 01.01.1900 до 31.12.2100.',
      (value: string | string[]) => {
        const validDate = (date: string) =>
          isCalendarDate(date) && date >= '1900-01-01' && date <= '2100-12-31'
        if (Array.isArray(value)) {
          return (
            isDateRange.value &&
            value.length === 2 &&
            value.every(validDate) &&
            value[0]! <= value[1]!
          )
        }
        return (
          !value ||
          (!isPlan.value && value === props.entry?.month) ||
          validDate(value)
        )
      },
    ),
  },
}))
const validationState = computed(() => ({
  ...draft,
  rating: rating.value,
  month: selectedDate.value,
  artist: draft.artist ?? '',
  author: draft.author ?? '',
  director: draft.director ?? '',
  genre: draft.genre ?? '',
  venue: draft.venue ?? '',
  theatreGenre: theatreGenre.value,
}))
const validation = useVuelidate(rules, validationState, { $lazy: true })
const fieldErrors = computed(() => ({
  type: String(validation.value.type.$errors[0]?.$message ?? ''),
  title: String(validation.value.title.$errors[0]?.$message ?? ''),
  artist: String(validation.value.artist.$errors[0]?.$message ?? ''),
  author: String(validation.value.author.$errors[0]?.$message ?? ''),
  director: String(validation.value.director.$errors[0]?.$message ?? ''),
  genre: String(validation.value.genre.$errors[0]?.$message ?? ''),
  venue: String(validation.value.venue.$errors[0]?.$message ?? ''),
  theatreGenre: String(
    validation.value.theatreGenre.$errors[0]?.$message ?? '',
  ),
  rating: String(validation.value.rating.$errors[0]?.$message ?? ''),
  review: String(validation.value.review.$errors[0]?.$message ?? ''),
  month: String(validation.value.month.$errors[0]?.$message ?? ''),
}))

async function submit() {
  if (photoBusy.value || props.saving || validating.value) return
  validating.value = true
  try {
    await nextTick()
    const valid = await validation.value.$validate()
    if (!valid) {
      await nextTick()
      formElement.value
        ?.querySelector<HTMLElement>('[aria-invalid="true"]')
        ?.focus()
      return
    }
    emit('save', {
      ...draft,
      companions: [...companions.value],
      photo: undefined,
      photos: [...photos.value],
      primaryPhotoIndex: photos.value.length
        ? primaryPhotoIndex.value
        : undefined,
      status: isPlan.value ? 'plan' : 'done',
      plannedDate: isPlan.value
        ? endDate.value || undefined
        : props.entry?.plannedDate,
      rating: isPlan.value ? null : rating.value,
      month: isPlan.value || !endDate.value ? null : endDate.value.slice(0, 7),
      date:
        !isPlan.value && isCalendarDate(endDate.value)
          ? endDate.value
          : undefined,
      dateStart:
        isDateRange.value && Array.isArray(selectedDate.value)
          ? selectedDate.value[0]
          : undefined,
      title: draft.title.trim(),
      review: draft.review.trim(),
      theatreGenre:
        draft.type === 'theatre' ? theatreGenre.value || undefined : undefined,
      lectureFormat:
        draft.type === 'lecture' ? lectureFormat.value || undefined : undefined,
      venue:
        hasVenue.value ? draft.venue?.trim() || undefined : undefined,
      artist: isMusic.value ? draft.artist?.trim() || undefined : undefined,
      author:
        draft.type === 'book' ? draft.author?.trim() || undefined : undefined,
      director: hasDirector.value
        ? draft.director?.trim() || undefined
        : undefined,
      genre: hasGenre.value ? draft.genre?.trim() || undefined : undefined,
    })
    await nextTick()
  } finally {
    validating.value = false
  }
}
</script>

<style scoped lang="scss" src="@/styles/catalog/entry-form-modal.scss"></style>
