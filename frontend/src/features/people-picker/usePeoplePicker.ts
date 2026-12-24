import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { SocialPerson } from '@/entities/person'
import { findPeople } from '@/api/social'
import { usePreferencesStore } from '@/stores/preferences'

export type PeopleGroup = 'friends' | 'others'
export interface PeopleSection {
  key: PeopleGroup
  title: string
  people: SocialPerson[]
  cursor: string | null
}

/**
 * Кого можно выбрать в «С кем» и в «Порекомендовать»: сначала друзья, ниже — остальные,
 * кого можно найти в поиске. Вторая группа есть, только пока открыт демо-режим
 * (`profilesOpen`): тогда сервер принимает советы и отметки не только для друзей.
 */
export function usePeoplePicker() {
  const preferences = usePreferencesStore()
  const open = computed(() => preferences.settings.profilesOpen)
  const query = ref<string | number>('')
  const lists = ref<Record<PeopleGroup, { people: SocialPerson[]; cursor: string | null }>>({
    friends: { people: [], cursor: null },
    others: { people: [], cursor: null },
  })
  const loading = ref(false), error = ref('')
  let version = 0, timer: ReturnType<typeof setTimeout> | undefined

  async function fetchGroup(group: PeopleGroup, cursor?: string) {
    const result = await findPeople(group === 'friends' ? 'friends' : 'search', String(query.value), cursor)
    // Общий поиск возвращает и друзей: они уже в первой группе.
    return { people: group === 'others' ? result.users.filter(person => !person.friend) : result.users, cursor: result.nextCursor }
  }
  async function load(more?: PeopleGroup) {
    const current = ++version; loading.value = true; error.value = ''
    try {
      if (more) {
        const page = await fetchGroup(more, lists.value[more].cursor ?? undefined)
        if (current === version) lists.value[more] = { people: [...lists.value[more].people, ...page.people], cursor: page.cursor }
      } else {
        const [friends, others] = await Promise.all([fetchGroup('friends'), open.value ? fetchGroup('others') : { people: [], cursor: null }])
        if (current === version) lists.value = { friends, others }
      }
    } catch (cause) {
      if (current === version) error.value = cause instanceof Error ? cause.message : 'Не удалось найти людей'
    } finally {
      if (current === version) loading.value = false
    }
  }
  const sections = computed<PeopleSection[]>(() => [
    { key: 'friends' as const, title: 'Друзья', ...lists.value.friends },
    ...(open.value ? [{ key: 'others' as const, title: 'Другие люди', ...lists.value.others }] : []),
  ].filter(section => section.people.length))
  const empty = computed(() => !sections.value.length)

  // Поиск меняет списки, но выбранные люди остаются выбранными.
  watch(query, () => { clearTimeout(timer); version++; timer = setTimeout(() => void load(), 250) })
  onMounted(() => void load())
  onBeforeUnmount(() => { version++; clearTimeout(timer) })
  return { open, query, sections, empty, loading, error, load }
}
