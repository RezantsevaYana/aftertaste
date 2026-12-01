import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { loadRandomPlan, loadRandomPlanOptions, type RandomPlanOptions } from '@/api/catalog'
import { usePreferencesStore } from '@/stores/preferences'
import type { CatalogCategory, Entry } from '@/entities/entry'

export type PickerStep = 'category' | 'genres' | 'drawing' | 'result'

export function usePlanPicker(initialCategory: CatalogCategory | 'all') {
  const preferences = usePreferencesStore()
  const step = ref<PickerStep>('category')
  const category = ref<CatalogCategory | 'all'>(initialCategory)
  const genres = ref<string[]>([])
  const options = ref<RandomPlanOptions>({ categories: [] })
  const optionsLoading = ref(true)
  const optionsError = ref('')
  const pending = ref(false)
  const error = ref('')
  const result = ref<Entry>()
  const resultCount = ref(0)
  const rouletteTitles = ref<string[]>([])
  let revealTimer: ReturnType<typeof setTimeout> | undefined
  let finishReveal: (() => void) | undefined
  let previousId: string | undefined
  let choiceGeneration = 0
  let optionsGeneration = 0
  let choiceController: AbortController | undefined
  let optionsController: AbortController | undefined

  const categories = computed(() => preferences.enabledCategories.map(item => ({
    value: item.key, label: item.name, icon: item.icon,
    count: options.value.categories.find(option => option.key === item.key)?.total ?? 0,
  })))
  const allCount = computed(() => categories.value.reduce((sum, item) => sum + item.count, 0))
  const categoryChoices = computed(() => [
    { value: 'all' as const, label: 'Любая категория', icon: 'lucide:shuffle', count: allCount.value },
    ...categories.value,
  ])
  const categoryLabel = computed(() => categoryChoices.value.find(item => item.value === category.value)?.label ?? 'Любая категория')
  const availableGenres = computed(() => {
    const values = new Map<string, { value: string; count: number }>()
    for (const item of options.value.categories) {
      if (!preferences.isEnabled(item.key as CatalogCategory) || category.value !== 'all' && item.key !== category.value) continue
      for (const genre of item.genres) {
        const key = genre.value.toLocaleLowerCase('ru')
        const existing = values.get(key)
        if (existing) existing.count += genre.count
        else values.set(key, { ...genre })
      }
    }
    return [...values.values()].sort((a, b) => a.value.localeCompare(b.value, 'ru'))
  })
  const candidateCount = computed(() => genres.value.length
    ? availableGenres.value.filter(item => genres.value.includes(item.value)).reduce((sum, item) => sum + item.count, 0)
    : categoryChoices.value.find(item => item.value === category.value)?.count ?? 0)
  const selectionLabel = computed(() => genres.value.length ? genres.value.join(' · ') : 'Любые жанры')

  function cancel() {
    choiceGeneration++
    showResultNow()
    choiceController?.abort()
    pending.value = false
  }
  watch([category, genres], () => {
    cancel()
    previousId = undefined
    error.value = ''
  }, { deep: true, flush: 'sync' })
  watch(category, () => { genres.value = [] }, { flush: 'sync' })

  async function loadOptions() {
    optionsController?.abort()
    const generation = ++optionsGeneration
    optionsController = new AbortController()
    optionsLoading.value = true
    optionsError.value = ''
    try {
      const data = await loadRandomPlanOptions(optionsController.signal)
      if (generation !== optionsGeneration) return
      options.value = data
      if (!categoryChoices.value.some(item => item.value === category.value)) category.value = 'all'
      genres.value = genres.value.filter(value => availableGenres.value.some(item => item.value === value))
    } catch {
      if (generation === optionsGeneration) optionsError.value = 'Не удалось загрузить планы. Проверь подключение и попробуй снова.'
    } finally {
      if (generation === optionsGeneration) optionsLoading.value = false
    }
  }
  async function pick() {
    if (pending.value || optionsLoading.value || optionsError.value || !candidateCount.value) return
    cancel()
    const generation = choiceGeneration
    choiceController = new AbortController()
    pending.value = true
    error.value = ''
    const previousStep = step.value
    rouletteTitles.value = []
    step.value = 'drawing'
    try {
      const data = await loadRandomPlan({ category: category.value, genres: [...genres.value], q: '', year: '' }, previousId, choiceController.signal)
      if (generation !== choiceGeneration) return
      if (!data.entry) {
        error.value = 'В этой подборке больше нет планов. Попробуй другую категорию или жанры.'
        step.value = 'genres'
        result.value = undefined
        await loadOptions()
        return
      }
      result.value = data.entry
      resultCount.value = data.total
      const titles = data.preview?.length ? data.preview.map(item => item.title) : [data.entry.title];
      const reel = Array.from({ length: 24 }, (_, index) => titles[index % titles.length]!)
      if (reel.at(-1) === data.entry.title) reel[reel.length - 1] = titles.find(title => title !== data.entry!.title) ?? data.entry.title
      rouletteTitles.value = [...reel, data.entry.title]
      if (data.total > 1 && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        await new Promise<void>(resolve => { finishReveal = resolve; revealTimer = setTimeout(showResultNow, 1400) });
      }
      if (generation !== choiceGeneration) return
      previousId = data.entry.id
      step.value = 'result' 
    } catch {
      if (generation === choiceGeneration) {
        step.value = previousStep
        error.value = 'Не удалось выбрать план. Попробуй ещё раз — твоя подборка сохранена.'
      }
    } finally {
      if (generation === choiceGeneration) pending.value = false
    }
  }
  function showResultNow() {
    clearTimeout(revealTimer)
    const resolve = finishReveal
    finishReveal = undefined
    resolve?.()
  }
  function goTo(destination: PickerStep) {
    cancel()
    error.value = ''
    step.value = destination
  }
  const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)')
  function onMotionChange(event: MediaQueryListEvent) { if (event.matches) showResultNow() }
  onMounted(() => { void loadOptions(); motionPreference.addEventListener('change', onMotionChange) })
  onBeforeUnmount(() => { cancel(); optionsGeneration++; optionsController?.abort(); motionPreference.removeEventListener('change', onMotionChange) })
  return { step, category, genres, categories, categoryChoices, categoryLabel, availableGenres, candidateCount, allCount, selectionLabel,
    optionsLoading, optionsError, pending, error, result, resultCount, rouletteTitles, showResultNow, loadOptions, pick, goTo, cancel }
}
