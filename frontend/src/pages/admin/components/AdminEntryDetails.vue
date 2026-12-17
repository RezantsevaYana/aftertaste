<template>
  <BaseModal title="Подробности записи" @close="emit('close')">
    <div class="admin-entry-details">
      <p v-if="loading" class="admin-detail-message" role="status">
        Загружаем запись…
      </p>
      <div v-else-if="error" class="admin-detail-error" role="alert">
        <p>{{ error }}</p>
        <BaseButton variant="secondary" @click="load"
          >Попробовать снова</BaseButton
        >
      </div>
      <template v-else-if="entry">
        <div class="admin-detail-heading">
          <span class="admin-detail-status">{{ statusLabel }}</span>
          <h3>{{ entry.title }}</h3>
          <p>
            {{ entry.categoryName
            }}<template v-if="entry.rating !== null">
              · Оценка {{ entry.rating }} / 10</template
            >
          </p>
        </div>
        <section
          v-for="section in sections"
          :key="section.title"
          class="admin-detail-section"
        >
          <h4>{{ section.title }}</h4>
          <dl>
            <div v-for="field in section.fields" :key="field.label">
              <dt>{{ field.label }}</dt>
              <dd>{{ field.value }}</dd>
            </div>
          </dl>
        </section>
        <p class="admin-detail-note">
          <BaseIcon icon="lucide:lock-keyhole" />Личные отзывы, фотографии и
          пометки «с кем» в админке не открываются.
        </p>
      </template>
    </div>
    <template #actions
      ><div class="modal__actions">
        <BaseButton variant="secondary" @click="modalClose">Закрыть</BaseButton>
      </div></template
    >
  </BaseModal>
</template>
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { adminEntry, type AdminEntryDetail } from '@/api/admin'
import { contentTypes, lectureFormats, theatreGenres } from '@/entities/entry'
import { BaseButton, BaseIcon, BaseModal } from '@/shared/ui'
import { dismissModal } from '@/shared/lib/modal'

const props = defineProps<{
  entryId: string
}>()
const emit = defineEmits<{
  close: []
}>()
const entry = ref<AdminEntryDetail>()
const loading = ref(true)
const error = ref('')
let controller: AbortController | undefined
const statusLabel = computed(() =>
  entry.value?.status === 'plan' ? 'В планах' : 'Впечатление',
)
function dateLabel(value: string | null, withTime = false) {
  if (!value) return 'Не указана'
  // Calendar dates have no timezone; parse locally to keep the selected day.
  const parsedValue =
    value.length === 7
      ? `${value}-01T12:00:00`
      : value.length === 10
        ? `${value}T12:00:00`
        : value
  const date = new Date(parsedValue)
  if (Number.isNaN(date.getTime())) return value
  if (value.length === 7)
    return date.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' })
  return withTime
    ? date.toLocaleString('ru-RU')
    : date.toLocaleDateString('ru-RU')
}
const sections = computed(() => {
  const item = entry.value
  if (!item) return []
  const typeLabel =
    contentTypes.find((type) => type.value === item.type)?.singular ?? item.type
  const theatreGenre = theatreGenres.find(
    (genre) => genre.value === item.theatreGenre,
  )?.label
  const work = [
    { label: 'Тип', value: typeLabel },
    { label: 'Автор', value: item.author },
    { label: 'Режиссёр', value: item.director },
    { label: 'Исполнитель', value: item.artist },
    { label: 'Жанр', value: item.genre },
    { label: 'Жанр спектакля', value: theatreGenre },
    { label: 'Формат', value: lectureFormats.find((format) => format.value === item.lectureFormat)?.label },
    { label: 'Место', value: item.venue },
  ].filter((field) => field.value)
  const dates =
    item.status === 'plan'
      ? [{ label: 'Дата плана', value: dateLabel(item.plannedDate) }]
      : [
          ...(item.dateStart
            ? [{ label: 'Начало', value: dateLabel(item.dateStart) }]
            : []),
          {
            label: item.dateStart ? 'Окончание' : 'Дата впечатления',
            value: dateLabel(item.date ?? item.month),
          },
        ]
  return [
    { title: 'О произведении', fields: work },
    {
      title: 'Владелец и доступ',
      fields: [
        {
          label: 'Ник',
          value: item.user ? `@${item.user.handle}` : 'Без владельца',
        },
        ...(item.user
          ? [
              { label: 'Email', value: item.user.email },
              {
                label: 'Аккаунт',
                value: item.user.blockedAt ? 'Заблокирован' : 'Активен',
              },
            ]
          : []),
        {
          label: 'Категория у владельца',
          value: item.categoryEnabled ? 'Включена' : 'Выключена',
        },
        {
          label: 'Видимость отзыва',
          value:
            item.effectiveReviewVisibility === 'friends'
              ? 'Друзьям'
              : 'Только владельцу',
        },
        ...(item.status === 'plan'
          ? [
              {
                label: 'Видимость планов',
                value: item.user?.plansVisible ? 'Друзьям' : 'Только владельцу',
              },
            ]
          : []),
      ],
    },
    {
      title: 'Даты и идентификатор',
      fields: [
        ...dates,
        { label: 'Добавлена', value: dateLabel(item.createdAt, true) },
        { label: 'Обновлена', value: dateLabel(item.updatedAt, true) },
        { label: 'ID записи', value: item.id },
      ],
    },
  ]
})
async function load() {
  controller?.abort()
  const request = new AbortController()
  controller = request
  loading.value = true
  error.value = ''
  try {
    const result = await adminEntry(props.entryId, request.signal)
    if (!request.signal.aborted) entry.value = result
  } catch (cause) {
    if (!request.signal.aborted)
      error.value =
        cause instanceof Error ? cause.message : 'Не удалось загрузить запись'
  } finally {
    if (!request.signal.aborted) loading.value = false
  }
}
async function modalClose() {
  await dismissModal(document.querySelector('dialog:has(.admin-entry-details)'))
}
onMounted(load)
onBeforeUnmount(() => controller?.abort())
</script>
<style scoped lang="scss" src="@/styles/admin/admin-entry-details.scss"></style>
