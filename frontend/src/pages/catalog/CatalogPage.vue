<template>
  <section class="intro">
    <div class="intro-copy">
      <h1>Моя <em>коллекция</em></h1>
      <p class="intro-description">
        Что уже было и до чего ещё не дошли руки.
      </p>
    </div>
    <div class="catalog-add-action">
      <BaseButton class="add-vinyl" size="compact" :disabled="isLoading || loadError" @click="addEntry"><img class="add-record" src="/brand/vinyl-mark-drawn-v2.svg" alt="" /> {{ addButtonLabel }}</BaseButton>
    </div>
  </section>
  <div class="catalog-head">
    <CatalogSections :model-value="activeSection" :sections="sections" @update:model-value="changeSection" />
    <div class="desktop-filters">
      <CatalogFilters v-model:search="search" v-model:date="dateFilter" v-model:year="yearFilter" :year-options="yearOptions" id-prefix="catalog" />
    </div>
  </div>
  <section ref="catalogViewport" class="catalog-section" aria-label="Каталог">
    <div ref="controlsSentinel" class="catalog-controls-sentinel" aria-hidden="true" />
    <div class="catalog-controls" :class="{ 'catalog-controls--stuck': controlsStuck }">
    <div class="catalog-toolbar">
      <div class="filters" role="group" aria-label="Тип контента">
        <BaseButton
          :size="controlsStuck ? 'dense' : 'compact'"
          :variant="activeType === 'all' ? 'primary' : 'secondary'"
          :aria-pressed="activeType === 'all'"
          @click="changeCategory('all')"
          >Все<span v-if="sectionCount" class="filter-count">{{ sectionCount }}</span></BaseButton
        >
        <BaseButton
          v-for="type in preferences.categoryOptions"
          :key="type.value"
          :size="controlsStuck ? 'dense' : 'compact'"
          :variant="activeType === type.value ? 'primary' : 'secondary'"
          :aria-pressed="activeType === type.value"
          @click="changeCategory(type.value)"
          >{{ type.label }}<!-- Пустая категория — без «0». --><span v-if="categoryCounts[type.value]" class="filter-count">{{ categoryCounts[type.value] }}</span></BaseButton
        >
        <IconButton icon="lucide:plus" label="Настроить категории" :size="controlsStuck ? 'dense' : 'compact'" @click="emit('categories')" />
      </div>
    </div>
    <div class="catalog-search-panel">
      <div class="mobile-search-row">
        <BaseInput id="mobile-catalog-search" v-model="search" label="Поиск по названию" type="search" />
        <BaseButton :size="controlsStuck ? 'dense' : 'compact'" variant="secondary" :aria-pressed="hasDateFilters" aria-haspopup="dialog" @click="filtersOpen = true">
          <BaseIcon icon="lucide:sliders-horizontal" /> {{ filterButtonLabel }}
        </BaseButton>
      </div>
    </div>
    </div>
      <!-- Без поиска и фильтров число записей уже на вкладке и на «Все»: строка видна только с «Найдено» или сортировкой. -->
      <div v-if="!loadError || visibleEntries.length" class="catalog-results" :class="{ 'catalog-results--quiet': !hasFilters && !canSort }">
        <div class="catalog-results__summary">
          <p role="status" :class="{ 'visually-hidden': !hasFilters }"><span v-if="hasFilters && (isLoading || isRefreshing)" class="catalog-results__skeleton"><BaseSkeleton /><span class="visually-hidden">{{ catalogResultsLabel }}</span></span><template v-else>{{ catalogResultsLabel }}</template></p>
          <!-- Сортировка — только в одной категории впечатлений: тихая кнопка рядом со счётчиком, нажатие меняет порядок внутри месяцев. -->
          <BaseButton
            v-if="canSort"
            class="catalog-sort"
            variant="text"
            :aria-label="sortOrder === 'rating' ? 'Сейчас по оценке. Сортировать по дате' : 'Сейчас по дате. Сортировать по оценке'"
            :disabled="isLoading"
            @click="sortOrder = sortOrder === 'rating' ? 'date' : 'rating'"
          ><BaseIcon icon="lucide:arrow-down-up" /> {{ sortOrder === 'rating' ? 'По оценке' : 'По дате' }}</BaseButton>
        </div>
        <BaseButton class="catalog-reset" :class="{ 'catalog-reset--hidden': !hasFilters }" :disabled="!hasFilters" variant="text" rotate-icon @click="resetFilters"><BaseIcon icon="lucide:rotate-ccw" /> Сбросить</BaseButton>
      </div>
    <!-- Выбирать не из чего — подбор не показываем. -->
    <SmoothReveal v-if="activeSection === 'plan'" :show="plansCount > 0">
      <PlanPickerBanner :disabled="isLoading || loadError" @open="pickerOpen = true" />
    </SmoothReveal>
    <EntryListSkeleton v-if="isLoading || (isRefreshing && !loadError)" :count="pageSize" />
    <div v-else-if="loadError && !visibleEntries.length" class="catalog-status">
      <p role="alert">Не удалось загрузить каталог. Проверь подключение и попробуй снова.</p>
      <BaseButton @click="reload">Попробовать снова</BaseButton>
    </div>
    <template v-else>
      <div v-if="loadError" class="catalog-refresh-error">
        <p role="alert">Не удалось обновить список. Пока показаны предыдущие записи.</p>
        <BaseButton size="compact" variant="secondary" @click="reload">Попробовать снова</BaseButton>
      </div>
      <EntryList
        :entries="visibleEntries"
        :filtered="hasFilters"
        :section="activeSection"
        :group-counts="groupCounts"
        :busy="isRefreshing"
        :by-rating="order === 'rating'"
        @open="selectedEntry = $event"
        @complete="completeEntry"
        @add="addEntry"
        @reset="resetFilters"
      />
      <EntryListSkeleton v-if="isLoadingMore" :count="pageSize" append />
      <div v-if="hasMore || moreError" ref="loadMoreSentinel" class="catalog-load-more">
        <p v-if="moreError" role="alert">{{ moreError }}</p>
        <BaseButton variant="secondary" :loading="isLoadingMore" :disabled="isRefreshing || loadError" loading-label="Загружаем…" @click="loadMore">{{ moreError ? 'Попробовать снова' : 'Показать ещё' }}</BaseButton>
      </div>
    </template>
  </section>
  <BaseModal ref="filterModal" v-if="filtersOpen" title="Фильтры" @close="filtersOpen = false">
    <CatalogFilters v-model:search="search" v-model:date="dateFilter" v-model:year="yearFilter" :year-options="yearOptions" id-prefix="mobile-catalog" stacked dates-only />
    <template #actions>
      <div class="modal__actions">
        <BaseButton variant="text" rotate-icon :disabled="!hasDateFilters" @click="resetDateFilters"><BaseIcon icon="lucide:rotate-ccw" /> Сбросить даты</BaseButton>
        <BaseButton :disabled="isLoading || isRefreshing" @click="filterModal?.requestClose()">Показать записи · {{ total }}</BaseButton>
      </div>
    </template>
  </BaseModal>
  <BaseToast v-if="toast" :message="toast" @close="toast = ''" />
  <BaseToast v-if="addedEntry" :key="addedEntry.id" status="success" :title="addedTitle" :message="`«${addedEntry.title}»`" @close="addedEntry = undefined">
    <template #actions>
      <BaseButton size="dense" variant="secondary" @click="showAddedEntry">Показать</BaseButton>
    </template>
  </BaseToast>
  <BaseToast v-if="completedPlan" :message="completionMessage" @close="completedPlan = undefined">
    <template #actions>
      <BaseButton size="dense" variant="secondary" :disabled="isUndoingCompletion" @click="showCompletedEntry">Посмотреть</BaseButton>
      <BaseButton size="dense" variant="secondary" :loading="isUndoingCompletion" :disabled="isSaving || isDeleting" @click="undoCompletion">Отменить</BaseButton>
    </template>
  </BaseToast>
  <ConfirmationModal
    v-if="invitePrompt"
    :title="preferences.settings.profilesOpen ? 'Позвать отмеченных?' : 'Позвать отмеченных друзей?'"
    :message="`В «С кем» отмечены: ${invitePrompt.names}. Им придёт приглашение добавить это впечатление себе — со своей оценкой. Твоя оценка, отзыв и фото не передаются.`"
    confirm-label="Отправить приглашения"
    cancel-label="Не сейчас"
    :loading="invitesSending"
    loading-label="Отправляем…"
    @confirm="sendInvites"
    @close="invitePrompt = undefined"
  />
  <PlanPickerModal v-if="pickerOpen" ref="pickerModal" :initial-category="activeType" @close="pickerOpen = false" />
  <EntryDetailsModal
    v-if="selectedEntry"
    ref="detailsModal"
    :entry="selectedEntry"
    :saving-visibility="isSaving"
    @visibility="changeReviewVisibility"
    @companions="updateCompanions"
    @close="selectedEntry = undefined"
    @edit="editEntry"
    @complete="completeEntry"
    @request-delete="requestEntryDeletion"
  />
  <EntryFormModal
    v-if="formOpen"
    :entry="editingEntry"
    :initial-type="newEntryType"
    :initial-custom-category-id="newEntryCustomCategoryId"
    :initial-status="activeSection"
    :completing="completingPlan"
    :with-companions="!completingPlan"
    :genre-suggestions="genreSuggestions"
    :saving="isSaving"
    @close="formOpen = false"
    @save="save"
  />
  <NotificationModal
    v-if="notification"
    v-bind="notification"
    @close="notification = undefined"
  />
  <ConfirmationModal
    v-if="entryToDelete"
    title="Удалить запись?"
    :message="deleteConfirmationMessage"
    confirm-label="Удалить навсегда"
    :loading="isDeleting"
    loading-label="Удаляем…"
    @close="entryToDelete = undefined"
    @confirm="deleteEntry"
  />
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { EntryListSkeleton, getTypeForCategory, isPlannedEntry } from '@/entities/entry'
import { formatDate, formatMonth } from '@/shared/lib/date'
import { usePreferencesStore } from '@/stores/preferences'
import type { CatalogCategory, EntryStatus } from '@/entities/entry'
import { BaseButton, BaseIcon, BaseInput, BaseModal, BaseSkeleton, NotificationModal, ConfirmationModal, BaseToast, IconButton, SmoothReveal } from '@/shared/ui'
import CatalogSections from '@/pages/catalog/components/CatalogSections.vue'
import CatalogFilters from '@/pages/catalog/components/CatalogFilters.vue'
import EntryList from '@/pages/catalog/components/EntryList.vue'
import { EntryFormModal } from '@/features/entry-form'
import PlanPickerBanner from '@/pages/catalog/components/PlanPickerBanner.vue'
import PlanPickerModal from '@/pages/catalog/components/PlanPickerModal.vue'
import EntryDetailsModal from '@/pages/catalog/components/EntryDetailsModal.vue'
import { useSocialStore } from '@/stores/social'
import { saveCompanions, type Companion } from '@/api/social'
import { useCatalog } from '@/pages/catalog/composables/useCatalog'
import { useCatalogViewport } from '@/pages/catalog/composables/useCatalogViewport'
import { transitionView } from '@/shared/lib/view-transition'
import { clearEntryLink } from '@/shared/lib/entry-link'
import { loadEntry } from '@/api/catalog'

const preferences = usePreferencesStore()
const emit = defineEmits<{
  categories: []
}>()
const section = defineModel<EntryStatus>('section', { default: 'done' })
const catalogViewport = ref<HTMLElement>()
const { pageSize, prefetchDistance, measure } = useCatalogViewport(catalogViewport)

const {
  isLoading, loadError, isSaving, isDeleting, toast, reload, resetFilters,
  entries, notification, activeType, search, dateFilter, yearFilter, yearOptions, hasFilters, formOpen, editingEntry,
  selectedEntry, entryToDelete, visibleEntries, addEntry, editEntry,
  genreSuggestions, activeSection, sections, changeSection: setSection, completingPlan, completeEntry, completedPlan,
  addedEntry, showAddedEntry, isUndoingCompletion, showCompletedEntry, undoCompletion,
  save, requestEntryDeletion, deleteEntry, changeReviewVisibility,
  sortOrder, canSort, order,
  total, groupCounts, categoryCounts, hasMore, isLoadingMore, isRefreshing, moreError, loadMore: fetchNextPage,
} = useCatalog(section, pageSize, measure)
const sectionCount = computed(() => sections.value.find(item => item.value === activeSection.value)?.count ?? 0)

async function loadMore() {
  measure()
  await fetchNextPage()
}

async function changeSection(value: EntryStatus) {
  if (value === activeSection.value) return
  await transitionView(() => setSection(value))
}

async function openLinkedEntry(id: string) {
  const entry = await loadEntry(id)
  activeSection.value = entry.status ?? 'done'
  selectedEntry.value = entry
}
watch(selectedEntry, (entry, previous) => {
  if (!entry && previous && new URL(window.location.href).searchParams.get('entry') === previous.id) clearEntryLink()
})

const plansCount = computed(() => sections.value.find(item => item.value === 'plan')?.count ?? 0)
const pickerOpen = ref(false)
const pickerModal = ref<InstanceType<typeof PlanPickerModal>>()
const detailsModal = ref<InstanceType<typeof EntryDetailsModal>>()
function updateCompanions(id: string, companions: Companion[]) {
  entries.value = entries.value.map(entry => entry.id === id ? { ...entry, companions } : entry)
  if (selectedEntry.value?.id === id) selectedEntry.value = { ...selectedEntry.value, companions }
}
async function canLeave() {
  const allowed = await detailsModal.value?.canLeave() ?? true
  if (allowed) pickerModal.value?.close()
  return allowed
}
defineExpose({ reload, syncControls, openLinkedEntry, canLeave })
const social = useSocialStore()
watch(() => social.catalogRevision, () => void reload())
const addButtonLabel = computed(() => activeSection.value === 'plan' ? 'Добавить в планы' : 'Добавить впечатление')
const catalogResultsLabel = computed(() => isLoading.value ? 'Загружаем записи…' : isRefreshing.value ? 'Обновляем записи…' : `${hasFilters.value ? 'Найдено' : 'Записей'}: ${total.value}`)

// Пока запись была планом, отметки оставались личными. После завершения предлагаем позвать друзей.
const invitePrompt = ref<{ entryId: string; names: string; companions: Companion[] }>()
const invitesSending = ref(false)
watch(completedPlan, plan => {
  const linked = plan?.companions?.filter(person => person.userId) ?? []
  if (plan && linked.length) invitePrompt.value = { entryId: plan.id, names: linked.map(person => person.name).join(', '), companions: plan.companions ?? [] }
})
async function sendInvites() {
  if (!invitePrompt.value || invitesSending.value) return
  invitesSending.value = true
  const { entryId, companions } = invitePrompt.value
  try {
    const result = await saveCompanions(entryId, companions)
    toast.value = result.invitationsSent
      ? `Приглашения отправлены · ${result.invitationsSent}`
      : preferences.settings.profilesOpen
        ? 'Приглашения не отправлены: отмеченные уже получили приглашение или принимают их только от друзей'
        : 'Приглашения не отправлены: отмеченные пока не в друзьях или уже получили приглашение'
  } catch (error) {
    toast.value = error instanceof Error ? error.message : 'Не удалось отправить приглашения'
  } finally {
    invitesSending.value = false
    invitePrompt.value = undefined
  }
}
const addedTitle = computed(() => {
  const entry = addedEntry.value
  if (!entry) return ''
  if (isPlannedEntry(entry)) return entry.plannedDate ? `Добавлено в планы на ${formatDate(entry.plannedDate)}` : 'Добавлено в планы'
  return entry.month ? `Добавлено в ${formatMonth(entry.month)}` : 'Впечатление сохранено'
})
const completionMessage = computed(() => `«${completedPlan.value?.title}» теперь во «Впечатлениях»`)

const controlsSentinel = ref<HTMLElement>()
const loadMoreSentinel = ref<HTMLElement>()
let paginationObserver: IntersectionObserver | undefined
function maybeLoadMore() {
  const element = loadMoreSentinel.value
  if (!element?.getClientRects().length || moreError.value || loadError.value || isRefreshing.value || isLoading.value || isLoadingMore.value || !hasMore.value) return
  const rect = element.getBoundingClientRect()
  if (rect.top < window.innerHeight + prefetchDistance.value && rect.bottom > 0) void loadMore()
}
watch([loadMoreSentinel, prefetchDistance], ([element]) => {
  paginationObserver?.disconnect()
  if (!element) return
  paginationObserver = new IntersectionObserver(maybeLoadMore, { rootMargin: `${prefetchDistance.value}px` })
  paginationObserver.observe(element)
}, { flush: 'post' })
watch([isLoadingMore, isRefreshing, hasMore], async () => { await nextTick(); maybeLoadMore() })
const controlsStuck = ref(false)
// Из глубины списка возвращаемся к его началу: иначе откроется середина новой категории.
function changeCategory(value: CatalogCategory | 'all') {
  if (activeType.value === value) return
  if (controlsStuck.value && controlsSentinel.value) {
    window.scrollBy({ top: controlsSentinel.value.getBoundingClientRect().top - 43, behavior: 'instant' })
  }
  activeType.value = value
}
function syncControls() {
  const element = controlsSentinel.value
  if (element?.getClientRects().length) {
    controlsStuck.value = element.getBoundingClientRect().top < 44
  }
}
let controlsObserver: IntersectionObserver | undefined
watch(controlsSentinel, (element) => {
  controlsObserver?.disconnect()
  controlsStuck.value = false
  if (!element) return
  controlsObserver = new IntersectionObserver(([entry]) => {
    if (entry && element.getClientRects().length) syncControls()
  })
  controlsObserver.observe(element)
}, { flush: 'post' })
onMounted(() => window.addEventListener('scroll', syncControls, { passive: true }))
onBeforeUnmount(() => {
  paginationObserver?.disconnect()
  controlsObserver?.disconnect()
  window.removeEventListener('scroll', syncControls)
})

const filterModal = ref<InstanceType<typeof BaseModal>>()
const filtersOpen = ref(false)
// Во «Всех» категорию не угадываем, чтобы фильм не сохранился книгой. Единственную включённую подставляем.
const newEntryCategory = computed(() => activeType.value !== 'all' ? activeType.value : preferences.enabledCategories.length === 1 ? preferences.enabledCategories[0]?.key : undefined)
const newEntryType = computed(() => newEntryCategory.value && getTypeForCategory(newEntryCategory.value))
const newEntryCustomCategoryId = computed(() => newEntryCategory.value?.startsWith('custom:') ? newEntryCategory.value.slice(7) : undefined)
const activeFilterCount = computed(() => Number(!!dateFilter.value.length) + Number(!!yearFilter.value))
const hasDateFilters = computed(() => activeFilterCount.value > 0)
function resetDateFilters() {
  dateFilter.value = ''
  yearFilter.value = ''
}
const filterButtonLabel = computed(() => activeFilterCount.value ? `Фильтры · ${activeFilterCount.value}` : 'Фильтры')
const mobileQuery = window.matchMedia('(max-width: 768px)')
function closeFiltersOnDesktop() {
  if (!mobileQuery.matches) filtersOpen.value = false
}
onMounted(() => mobileQuery.addEventListener('change', closeFiltersOnDesktop))
onBeforeUnmount(() => mobileQuery.removeEventListener('change', closeFiltersOnDesktop))

const deleteConfirmationMessage = computed(() =>
  entryToDelete.value
    ? `«${entryToDelete.value.title}» исчезнет из каталога без возможности восстановления.`
    : '',
)
</script>

<style scoped lang="scss" src="@/styles/catalog/catalog-page.scss"></style>
