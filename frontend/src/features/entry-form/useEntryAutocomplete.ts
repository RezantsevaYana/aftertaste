import { onBeforeUnmount, onMounted, ref, shallowRef, type Ref } from 'vue'
import type { ContentType, EntryDraft } from '@/entities/entry'
import { loadEntrySuggestions, type EntrySuggestion, type SuggestionField } from '@/api/catalog'
import { loadLookupDetails, loadLookupPoster, lookupTypes, searchLookup, type LookupField, type LookupFill, type LookupItem, type LookupResult } from '@/api/lookup'
import type { AutocompleteOption } from '@/shared/ui'

export type AutocompleteField = 'title' | SuggestionField
type FillField = keyof LookupFill

const DEBOUNCE_MS = 300
const MIN_QUERY = 2
const LOCAL_LIMIT = 5
const LOCAL_GROUP = 'Из твоих записей'

// Свои значения подсказываем из соседних категорий: режиссёр фильма ставил и спектакль, в одном музее бывают и лекции.
const relatedTypes: Record<SuggestionField, readonly ContentType[]> = {
  director: ['film', 'series', 'theatre'],
  author: ['book'],
  artist: ['song', 'album'],
  venue: ['theatre', 'exhibition', 'concert', 'lecture'],
}

function hasExternal(field: AutocompleteField, type: ContentType) {
  if (field === 'title') return lookupTypes.includes(type)
  if (field === 'director') return type === 'film' || type === 'series'
  if (field === 'author') return type === 'book'
  if (field === 'artist') return type === 'song' || type === 'album'
  return false
}

const normalize = (text: string) => text.normalize('NFKC').toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/\s+/g, ' ').trim()

// Ответы каталогов на время сессии: стёртая и заново набранная буква не идёт на сервер.
const externalCache = new Map<string, LookupResult>()
function remember(key: string, value: LookupResult) {
  externalCache.set(key, value)
  if (externalCache.size > 100) externalCache.delete(externalCache.keys().next().value!)
}

function localMatches(values: readonly EntrySuggestion[], field: SuggestionField, type: ContentType, query: string) {
  const related = relatedTypes[field]
  const merged = new Map<string, { value: string; count: number; sameType: boolean }>()
  for (const item of values) {
    if (item.field !== field || !related.includes(item.type)) continue
    const key = normalize(item.value)
    const current = merged.get(key) ?? { value: item.value, count: 0, sameType: false }
    current.count += item.count
    current.sameType ||= item.type === type
    merged.set(key, current)
  }
  const needle = normalize(query)
  const scored = [...merged].flatMap(([key, item]) => {
    if (!needle) return [{ ...item, score: 0 }]
    if (key === needle) return []
    const score = key.startsWith(needle) ? 0 : key.split(/[\s.,-]+/).some(word => word.startsWith(needle)) ? 1 : key.includes(needle) ? 2 : -1
    return score < 0 ? [] : [{ ...item, score }]
  })
  scored.sort((a, b) => a.score - b.score || Number(b.sameType) - Number(a.sameType) || b.count - a.count)
  return scored.slice(0, LOCAL_LIMIT).map(item => item.value)
}

/**
 * Автоподсказки формы записи: свои прежние значения и внешние каталоги (через наш сервер).
 * Открыт всегда один список, поэтому состояние общее — для поля, в котором сейчас печатают.
 */
export function useEntryAutocomplete(draft: EntryDraft, options: {
  /** Можно ли заполнить поле у текущей категории (режиссёр только у фильмов, сериалов и спектаклей…). */
  applies: (field: FillField) => boolean
  /** Жанр каталога приводим к пресету формы: «драма» → «Драма». */
  normalizeGenre: (genre: string) => string
  /** Фото записи: постер или обложка из каталога встаёт сюда, только если своих фото нет. */
  photos: Ref<string[]>
}) {
  const localValues = shallowRef<EntrySuggestion[]>([])
  const activeField = ref<AutocompleteField>()
  const localOptions = shallowRef<string[]>([])
  const external = shallowRef<LookupResult>({ items: [], source: null })
  const loading = ref(false)
  // Значения, подставленные из подсказки: их можно заменить следующим выбором, своё — нет.
  const autoFilled = new Map<FillField, string>()
  let autoPoster: string | undefined
  let timer: number | undefined
  let request: AbortController | undefined
  let pickToken = 0

  const loadLocal = new AbortController()
  onMounted(async () => {
    try {
      localValues.value = (await loadEntrySuggestions(loadLocal.signal)).values
    } catch {
      // Без своих подсказок форма работает как раньше.
    }
  })
  onBeforeUnmount(() => {
    loadLocal.abort()
    request?.abort()
    window.clearTimeout(timer)
  })

  function search(field: AutocompleteField, text: string) {
    activeField.value = field
    localOptions.value = field === 'title' ? [] : localMatches(localValues.value, field, draft.type, text)
    window.clearTimeout(timer)
    request?.abort()
    const query = text.replace(/\s+/g, ' ').trim()
    const type = draft.type
    if (!hasExternal(field, type) || query.length < MIN_QUERY) {
      external.value = { items: [], source: null }
      loading.value = false
      return
    }
    const key = `${type}|${field}|${normalize(query)}`
    const cached = externalCache.get(key)
    if (cached) {
      external.value = cached
      loading.value = false
      return
    }
    loading.value = true
    timer = window.setTimeout(async () => {
      const controller = new AbortController()
      request = controller
      try {
        const result = await searchLookup(type, field as LookupField, query, controller.signal)
        remember(key, result)
        if (!controller.signal.aborted) external.value = result
      } catch {
        if (!controller.signal.aborted) external.value = { items: [], source: null }
      } finally {
        if (!controller.signal.aborted) loading.value = false
      }
    }, DEBOUNCE_MS)
  }

  function optionsFor(field: AutocompleteField): AutocompleteOption[] {
    if (activeField.value !== field) return []
    const own = localOptions.value.map((value, index) => ({ key: `local:${index}`, label: value, group: LOCAL_GROUP }))
    const known = new Set(localOptions.value.map(normalize))
    const group = external.value.source ? `Из ${external.value.source}` : undefined
    const found = external.value.items.flatMap((item, index) =>
      // Своё значение уже есть выше — не повторяем его из каталога.
      field !== 'title' && known.has(normalize(item.label)) ? [] : [{ key: `external:${index}`, label: item.label, meta: item.meta, group }],
    )
    return [...own, ...found]
  }

  const loadingFor = (field: AutocompleteField) => activeField.value === field && loading.value

  function setField(field: FillField, value: string) {
    if (field === 'genre') value = options.normalizeGenre(value)
    draft[field] = value
    autoFilled.set(field, value)
  }

  function fillEmpty(fill: LookupFill, except?: FillField) {
    for (const [field, value] of Object.entries(fill) as [FillField, string | undefined][]) {
      if (!value || field === except || !options.applies(field)) continue
      const current = draft[field]?.trim() ?? ''
      if (!current || current === autoFilled.get(field)) setField(field, value)
    }
  }

  function select(field: AutocompleteField, option: AutocompleteOption) {
    const token = ++pickToken
    if (option.key.startsWith('local:')) {
      draft[field] = option.label
      autoFilled.delete(field as FillField)
      return
    }
    const item: LookupItem | undefined = external.value.items[Number(option.key.slice('external:'.length))]
    if (!item) return
    const primary = field as FillField
    setField(primary, item.fill[primary] ?? item.label)
    fillEmpty(item.fill)
    if (!item.ref) return
    const type = draft.type
    // Режиссёр и жанр приходят вторым запросом; если человек тем временем поменял категорию или выбрал другое — не трогаем.
    loadLookupDetails(item.ref)
      .then(({ fill }) => {
        // Выбранное поле остаётся как выбрали; исключение — имя человека, которое TMDB хранит латиницей.
        if (token === pickToken && draft.type === type) fillEmpty(fill, primary === 'director' ? undefined : primary)
      })
      .catch(() => undefined)
    // Постер — третьим запросом, чтобы режиссёр и жанр не ждали картинку. Свои фото он не трогает.
    if (primary !== 'title') return
    loadLookupPoster(item.ref)
      .then(({ poster }) => {
        if (!poster || token !== pickToken || draft.type !== type) return
        const current = options.photos.value
        if (current.length && !(current.length === 1 && current[0] === autoPoster)) return
        options.photos.value = [poster]
        autoPoster = poster
      })
      .catch(() => undefined)
  }

  return { search, optionsFor, loadingFor, select }
}
