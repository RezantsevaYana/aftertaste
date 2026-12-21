import { createId } from '@/shared/lib/uuid'
import { usePreferencesStore } from '@/stores/preferences'
import { dismissModal } from '@/shared/lib/modal'
import { nextTick, ref, type Ref } from 'vue'
import type { Entry, EntryDraft, EntryStatus } from '@/entities/entry'
import { isPlannedEntry, getCatalogCategory } from '@/entities/entry'
import { useCatalogQuery } from '@/pages/catalog/composables/useCatalogQuery'
import { saveCompanions } from '@/api/social'
import { createEntry, deleteEntry as deleteCatalogEntry, loadEntry, updateEntry } from '@/api/catalog'

// Состояние и сценарии одного экземпляра страницы каталога.
export function useCatalog(activeSection: Ref<EntryStatus>, pageSize: Ref<number>, measurePage: () => void) {
  const preferences = usePreferencesStore()
  const catalog = useCatalogQuery(activeSection, pageSize, measurePage)
  const { entries, activeType, search, dateFilter, yearFilter, hasFilters, resetFilters, reload } = catalog
  const notification = ref<{
    status: 'success' | 'error'
    title: string
    message: string
  }>()
  const isSaving = ref(false)
  const isDeleting = ref(false)
  const toast = ref('')
  const completingPlan = ref(false)
  // Новая запись, которой нет среди загруженных строк: список идёт по дате, и она могла встать далеко внизу.
  const addedEntry = ref<Entry>()
  const completedPlan = ref<Entry>()
  const isUndoingCompletion = ref(false)
  const formOpen = ref(false)
  const editingEntry = ref<Entry>()
  // Один id на все попытки сохранить новую запись, чтобы повтор не создал вторую.
  let newEntryId: string | undefined
  const selectedEntry = ref<Entry>()
  const entryToDelete = ref<Entry>()
  const visibleEntries = entries
  function addEntry() {
    if (catalog.isLoading.value || catalog.loadError.value) return
    if (!preferences.enabledCategories.length) { toast.value = 'Сначала включи категории в личном кабинете'; return }
    editingEntry.value = undefined
    newEntryId = undefined
    completingPlan.value = false
    formOpen.value = true
  }
  function changeSection(status: EntryStatus) {
    if (activeSection.value === status) return
    activeSection.value = status
  }
  async function completeEntry(entry: Entry) {
    if (!isPlannedEntry(entry) || isSaving.value || isUndoingCompletion.value) return
    if (selectedEntry.value) {
      await dismissModal(document.querySelector<HTMLDialogElement>('dialog:has(.detail-meta)'))
      selectedEntry.value = undefined
    }
    editingEntry.value = entry
    completingPlan.value = true
    await nextTick()
    formOpen.value = true
  }
  async function showCompletedEntry() {
    const entry = completedPlan.value
    if (!entry) return
    changeSection('done')
    resetFilters()
    if (activeType.value !== 'all') activeType.value = getCatalogCategory(entry.type, entry.customCategoryId)
    completedPlan.value = undefined
    await nextTick()
    await reload()
    await nextTick()
    const card = document.getElementById(`entry-${entry.id}`)
    card?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    card?.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true })
    if (!card) {
      try { selectedEntry.value = await loadEntry(entry.id) }
      catch { notification.value = { status: 'error', title: 'Не удалось открыть запись', message: 'Впечатление сохранено. Проверь подключение и попробуй ещё раз.' } }
    }
  }
  async function undoCompletion() {
    if (!completedPlan.value || isUndoingCompletion.value || isSaving.value || isDeleting.value) return
    isUndoingCompletion.value = true
    try {
      const restored = await updateEntry(completedPlan.value)
      entries.value = entries.value.map(entry => entry.id === restored.id ? restored : entry)
      completedPlan.value = undefined
      await reload()
      toast.value = 'Вернули в планы'
    } catch {
      notification.value = { status: 'error', title: 'Не удалось вернуть запись', message: 'Проверь подключение и попробуй ещё раз. Впечатление сохранено.' }
    } finally {
      isUndoingCompletion.value = false
    }
  }
  function showAddedEntry() {
    selectedEntry.value = addedEntry.value
    addedEntry.value = undefined
  }
  async function editEntry() {
    completingPlan.value = false
    editingEntry.value = selectedEntry.value
    selectedEntry.value = undefined
    await nextTick()
    formOpen.value = true
  }
  async function save(draft: EntryDraft) {
    if (isSaving.value) return
    isSaving.value = true
    toast.value = ''
    addedEntry.value = undefined
    const isEditing = !!editingEntry.value
    const planBeforeSave = completingPlan.value && editingEntry.value ? { ...editingEntry.value } : undefined
    try {
      const entry: Entry = {
        ...draft,
        id: editingEntry.value?.id ?? (newEntryId ??= createId()),
      }
      let savedEntry = isEditing ? await updateEntry(entry) : await createEntry(entry)
      newEntryId = undefined
      // «С кем» хранится отдельным запросом: он же рассылает приглашения друзьям.
      const companions = draft.companions ?? []
      let companionsError: typeof notification.value
      if (JSON.stringify(companions) !== JSON.stringify(savedEntry.companions ?? [])) {
        try {
          savedEntry = { ...savedEntry, companions: (await saveCompanions(savedEntry.id, companions)).companions }
        } catch (error) {
          companionsError = {
            status: 'error',
            title: 'Запись сохранена, но без «С кем»',
            message: `${error instanceof Error ? error.message : 'Не удалось сохранить отметки.'} Отметить людей можно в карточке записи.`,
          }
        }
      }
      const updated = isEditing
        ? entries.value.map((item) => (item.id === savedEntry.id ? savedEntry : item))
        : [savedEntry, ...entries.value]
      entries.value = updated
      await dismissModal(document.querySelector<HTMLDialogElement>('dialog:has(.entry-form)'))
      formOpen.value = false
      if (companionsError) notification.value = companionsError
      if (!isEditing) resetFilters()
      await nextTick()
      await reload()
      await nextTick()
      if (!isEditing) {
        const card = document.getElementById(`entry-${savedEntry.id}`)
        card?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
        card?.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true })
        if (!card && !companionsError) {
          addedEntry.value = savedEntry
          return
        }
      }
      // Ошибка уже говорит, что запись сохранена: второе уведомление закрыло бы её.
      if (companionsError) return
      completedPlan.value = planBeforeSave
      toast.value = planBeforeSave ? '' : isEditing ? 'Изменения сохранены' : isPlannedEntry(savedEntry) ? 'Добавлено в планы' : 'Впечатление сохранено'
    } catch (error) {
      notification.value = {
        status: 'error',
        title: 'Не удалось сохранить',
        message:
          `${error instanceof Error ? error.message : 'Сервер не сохранил запись. Проверь подключение и повтори попытку.'} Все заполненные поля остались в форме.`,
      }
    } finally {
      isSaving.value = false
    }
  }
  async function changeReviewVisibility(visibility: 'inherit' | 'private' | 'friends') {
    if (!selectedEntry.value || isSaving.value) return
    const entryId = selectedEntry.value.id
    isSaving.value = true
    try {
      const saved = await updateEntry({ ...selectedEntry.value, reviewVisibility: visibility })
      entries.value = entries.value.map(entry => entry.id === saved.id ? saved : entry)
      if (selectedEntry.value?.id === entryId) selectedEntry.value = saved
      toast.value = 'Видимость рецензии сохранена'
    } catch {
      notification.value = { status: 'error', title: 'Не удалось сохранить', message: 'Попробуй изменить видимость ещё раз.' }
    } finally { isSaving.value = false }
  }
  function requestEntryDeletion() {
    entryToDelete.value = selectedEntry.value
  }
  async function deleteEntry() {
    const entry = entryToDelete.value
    if (!entry || isDeleting.value) return
    isDeleting.value = true
    toast.value = ''
    try {
      await deleteCatalogEntry(entry.id)
      const updated = entries.value.filter((item) => item.id !== entry.id)
      entries.value = updated
      if (completedPlan.value?.id === entry.id) completedPlan.value = undefined
      if (addedEntry.value?.id === entry.id) addedEntry.value = undefined
      await dismissModal(Array.from(document.querySelectorAll<HTMLDialogElement>('dialog[open]')).at(-1) ?? null)
      entryToDelete.value = undefined
      if (selectedEntry.value?.id === entry.id) {
        await dismissModal(document.querySelector<HTMLDialogElement>('dialog:has(.detail-meta)'))
        selectedEntry.value = undefined
      }
      await reload()
      toast.value = `Запись «${entry.title}» удалена`
    } catch {
      notification.value = {
        status: 'error',
        title: 'Не удалось удалить запись',
        message:
          'Сервер не удалил запись. Проверь подключение и повтори попытку.',
      }
    } finally {
      isDeleting.value = false
    }
  }

  return {
    ...catalog, isSaving, isDeleting, toast,
    entries, notification, activeType, search, dateFilter, yearFilter, hasFilters, formOpen, editingEntry,
    selectedEntry, entryToDelete, visibleEntries, addEntry, editEntry,
    activeSection, changeSection, completingPlan, completeEntry, completedPlan,
    addedEntry, showAddedEntry, isUndoingCompletion, showCompletedEntry, undoCompletion,
    save, requestEntryDeletion, deleteEntry, changeReviewVisibility,
  }
}
