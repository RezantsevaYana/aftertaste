import { computed } from 'vue'
import type { Work } from '@/api/social'
import type { EntryDraft } from '@/entities/entry'
import { createId } from '@/shared/lib/uuid'
import { usePreferencesStore } from '@/stores/preferences'

const normalized = (value?: string | null) =>
  value?.normalize('NFKC').trim().toLocaleLowerCase('ru')

/**
 * Черновик своей записи по чужому произведению. Своя категория друга подбирается по имени;
 * если её нет, форма предлагает создать такую же при сохранении.
 */
export function useWorkPrefill(work: () => Work) {
  const preferences = usePreferencesStore()
  const pendingCategoryId = createId()
  const matchingCategory = computed(() =>
    preferences.categories.find(
      (category) =>
        category.custom &&
        normalized(category.name) === normalized(work().customCategoryName),
    ),
  )
  const suggestedCategory = computed(() =>
    work().type === 'custom' && !matchingCategory.value
      ? {
          id: pendingCategoryId,
          name: work().customCategoryName || 'Своя категория',
        }
      : undefined,
  )
  function createDraft(): EntryDraft {
    const { type, title, author, artist, director, genre } = work()
    return {
      type,
      title,
      status: 'done',
      rating: null,
      review: '',
      photos: [],
      month: null,
      author: author ?? undefined,
      artist: artist ?? undefined,
      director: director ?? undefined,
      genre: genre ?? undefined,
      customCategoryId:
        type === 'custom'
          ? (matchingCategory.value?.customCategoryId ?? pendingCategoryId)
          : undefined,
      reviewVisibility: 'inherit',
    }
  }
  const usesSourceCategory = (draft: EntryDraft) =>
    draft.type === 'custom' && draft.customCategoryId === pendingCategoryId
  return { suggestedCategory, createDraft, usesSourceCategory }
}
