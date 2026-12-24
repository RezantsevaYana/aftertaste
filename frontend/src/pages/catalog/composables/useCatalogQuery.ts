import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import type { CatalogCategory, Entry, EntryStatus } from '@/entities/entry'
import { loadEntries, loadCatalogMetadata, type CatalogMetadata, type CatalogOrder, type CatalogQuery } from '@/api/catalog'
import { usePreferencesStore } from '@/stores/preferences'

const SEARCH_DELAY = 350
const MORE_PAGE_SIZE = 24

export function useCatalogQuery(activeSection: Ref<EntryStatus>, pageSize: Ref<number>, measurePage: () => void) {
  const preferences = usePreferencesStore()
  const entries = ref<Entry[]>([])
  const activeType = ref<CatalogCategory | 'all'>('all')
  const search = ref<string | number>('')
  const dateFilter = ref<string | string[]>('')
  const yearFilter = ref('')
  // Сортировка — только внутри одной категории впечатлений; в «Все» и в планах всегда по дате.
  const sortOrder = ref<CatalogOrder>('date')
  const canSort = computed(() => activeSection.value === 'done' && activeType.value !== 'all')
  const order = computed<CatalogOrder>(() => canSort.value ? sortOrder.value : 'date')
  const metadata = ref<CatalogMetadata>({ counts: { done: 0, plan: 0 }, years: [], genreSuggestions: {}, categories: {} })
  const total = ref(0)
  const groupCounts = ref<Record<string, number>>({})
  const nextCursor = ref<string | null>(null)
  const loading = ref(true)
  const isLoadingMore = ref(false)
  const searchPending = ref(false)
  const loadError = ref(false)
  const moreError = ref('')
  const settledSearch = ref('')
  let generation = 0
  let controller: AbortController | undefined
  let searchTimer: ReturnType<typeof setTimeout> | undefined
  let metadataKey = ''
  const hasMore = computed(() => !!nextCursor.value)
  const isLoading = computed(() => loading.value && !entries.value.length)
  const isRefreshing = computed(() => searchPending.value || loading.value && !!entries.value.length)
  const hasFilters = computed(() => !!String(search.value).trim() || !!dateFilter.value.length || !!yearFilter.value)
  const genreSuggestions = computed(() => metadata.value.genreSuggestions)
  const categoryCounts = computed(() => metadata.value.categories)
  const yearOptions = computed(() => metadata.value.years.map(year => ({ value: year, label: year })))
  const sections = computed(() => [
    { value: 'done' as const, label: 'Впечатления', count: metadata.value.counts.done },
    { value: 'plan' as const, label: 'Планы', count: metadata.value.counts.plan },
  ])
  const enabledKey = computed(() => preferences.enabledCategories.map(category => category.key).join(','))

  function query(): CatalogQuery {
    const date = dateFilter.value
    const range = Array.isArray(date) ? date : date.length === 10 ? [date, date] : []
    return {
      status: activeSection.value, category: activeType.value, q: settledSearch.value, year: yearFilter.value,
      ...(range[0] && range[1] ? { from: range[0], to: range[1] } : {}),
      ...(typeof date === 'string' && date.length === 2 ? { month: date } : {}),
      limit: pageSize.value,
      ...(order.value === 'rating' ? { order: 'rating' as const } : {}),
    }
  }
  function cancel() {
    generation++
    controller?.abort()
    isLoadingMore.value = false
  }
  function refresh(preserve: boolean, forceMetadata = false) {
    cancel()
    const version = generation
    controller = new AbortController()
    const signal = controller.signal
    const loadedCount = entries.value.length
    if (!preserve) { entries.value = []; nextCursor.value = null; total.value = 0; groupCounts.value = {} }
    loading.value = true
    loadError.value = false
    moreError.value = ''
    const request = (async () => {
      try {
        await nextTick()
        if (version !== generation) return
        measurePage()
        const current = query()
        const desired = preserve ? Math.max(pageSize.value, loadedCount) : pageSize.value
        const key = `${current.status}:${enabledKey.value}`
        const metaRequest = forceMetadata || metadataKey !== key
          ? loadCatalogMetadata(current.status, signal)
          : Promise.resolve(metadata.value)
        const listRequest = (async () => {
          let cursor: string | undefined
          const collected: Entry[] = []
          let result
          do {
            result = await loadEntries({ ...current, cursor, limit: Math.min(60, desired - collected.length) }, signal)
            collected.push(...result.entries)
            cursor = result.nextCursor ?? undefined
          } while (cursor && collected.length < desired)
          return { ...result!, entries: collected }
        })()
        const [result, meta] = await Promise.all([listRequest, metaRequest])
        if (version !== generation) return
        entries.value = result.entries
        total.value = result.total
        groupCounts.value = result.groupCounts
        nextCursor.value = result.nextCursor
        metadata.value = meta
        metadataKey = key
      } catch {
        if (version === generation) loadError.value = true
      } finally {
        if (version === generation) loading.value = false
      }
    })()
    return request
  }
  async function loadMore() {
    if (!nextCursor.value || loading.value || searchPending.value || isLoadingMore.value || loadError.value) return
    const version = generation
    const cursor = nextCursor.value
    isLoadingMore.value = true
    moreError.value = ''
    try {
      // Первая часть — по высоте экрана, «Показать ещё» добавляет сразу побольше.
      const result = await loadEntries({ ...query(), cursor, limit: Math.max(pageSize.value, MORE_PAGE_SIZE) }, controller?.signal)
      if (version !== generation) return
      const known = new Set(entries.value.map(entry => entry.id))
      entries.value.push(...result.entries.filter(entry => !known.has(entry.id)))
      total.value = result.total
      groupCounts.value = result.groupCounts
      nextCursor.value = result.nextCursor
    } catch {
      if (version === generation) moreError.value = 'Не удалось загрузить следующие записи. Попробуй ещё раз.'
    } finally {
      if (version === generation) isLoadingMore.value = false
    }
  }
  function resetFilters() { search.value = ''; dateFilter.value = ''; yearFilter.value = '' }
  function reload() {
    clearTimeout(searchTimer)
    searchPending.value = false
    settledSearch.value = String(search.value).trim()
    return refresh(true, true)
  }
  watch(search, () => {
    clearTimeout(searchTimer)
    cancel()
    loading.value = false
    searchPending.value = true
    searchTimer = setTimeout(() => {
      searchPending.value = false
      settledSearch.value = String(search.value).trim()
      void refresh(false)
    }, SEARCH_DELAY)
  }, { flush: 'sync' })
  watch([activeSection, activeType, dateFilter, yearFilter, enabledKey, order], () => {
    clearTimeout(searchTimer)
    searchPending.value = false
    settledSearch.value = String(search.value).trim()
    if (activeType.value !== 'all' && !preferences.isEnabled(activeType.value)) activeType.value = 'all'
    void refresh(false)
  }, { deep: true })
  // Смена «Впечатления / Планы» начинает с чистого листа: и фильтры, и категория сбрасываются на «Все».
  watch(activeSection, () => { resetFilters(); activeType.value = 'all' }, { flush: 'sync' })
  onBeforeUnmount(() => { clearTimeout(searchTimer); cancel() })
  onMounted(() => { void refresh(false) })

  return { entries, categoryCounts, activeType, sortOrder, canSort, order, search, dateFilter, yearFilter, total, groupCounts, hasMore, isLoading, isLoadingMore, isRefreshing, loadError, moreError, genreSuggestions, yearOptions, sections, hasFilters, resetFilters, reload, loadMore }
}
