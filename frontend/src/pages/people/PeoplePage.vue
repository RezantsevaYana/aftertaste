<template>
  <section class="people-page">
    <template v-if="!selectedId">
      <div class="social-heading"><h1>Люди</h1><p>Ищи друзей и подглядывай, что они смотрят и читают.</p></div>
      <nav v-sliding-tabs class="social-tabs" aria-label="Люди"><button v-for="item in tabs" :key="item.value" type="button" :aria-current="tab === item.value ? 'page' : undefined" @click="tab = item.value; query = ''">{{ item.label }}<span v-if="item.count !== undefined">{{ item.count }}</span></button></nav>
      <div class="people-search"><BaseInput id="people-search" v-model="query" type="search" label="Имя или ник" maxlength="100" /></div>
      <p v-if="error" class="social-error" role="alert">{{ error }} <button type="button" @click="load()">Попробовать снова</button></p>
      <div v-if="loading" class="social-loading" role="status"><VinylLoader />Ищем людей…</div>
      <div v-else class="people-list">
        <template v-for="(person, index) in sortedUsers" :key="person.id">
        <h2 v-if="requestHeading(index)" class="people-group-title">{{ requestHeading(index) }}</h2>
        <article class="person-row">
          <button type="button" class="person-identity" :disabled="busy" @click="openPerson(person.id)"><UserAvatar :avatar="person.avatar" :first-name="person.firstName" :last-name="person.lastName" size="medium" /><span><strong>{{ personName(person) }}</strong><small>@{{ person.handle }}</small></span></button>
          <PersonActions :person="person" :busy="busy" :loading-action="busyPersonId === person.id ? busyAction : ''" @action="act(person, $event)" />
        </article>
        </template>
        <div v-if="!users.length && !error" class="social-empty"><h2>{{ emptyTitle }}</h2><p>{{ emptyText }}</p><BaseButton v-if="tab !== 'search'" variant="secondary" @click="tab = 'search'">Найти людей</BaseButton></div>
        <BaseButton v-if="nextCursor" variant="secondary" :loading="loadingMore" @click="load(true)">Показать ещё</BaseButton>
      </div>
    </template>
    <template v-else>
      <div class="people-back"><BaseButton variant="secondary" size="compact" :disabled="busy" @click="closePerson">Назад к людям</BaseButton></div>
      <EntryListSkeleton v-if="profileLoading" />
      <p v-if="error" class="social-error" role="alert">{{ error }} <button type="button" @click="loadProfile()">Попробовать снова</button></p>
      <template v-if="collection && !profileLoading">
        <section class="person-profile"><UserAvatar :avatar="collection.person.avatar" :first-name="collection.person.firstName" :last-name="collection.person.lastName" size="large" /><div class="person-profile__identity"><h1>{{ personName(collection.person) }}</h1><p>@{{ collection.person.handle }}<span v-if="collection.person.friend" class="person-profile__status"><BaseIcon icon="lucide:check" />Вы друзья</span></p></div><PersonActions :person="collection.person" allow-remove hide-status :busy="busy" :loading-action="busyPersonId === collection.person.id ? busyAction : ''" @action="act(collection.person, $event)" /></section>
        <div class="public-head">
          <nav v-sliding-tabs class="social-tabs" aria-label="Коллекция пользователя"><button type="button" :aria-current="shelf === 'done' ? 'page' : undefined" @click="changeShelf('done')">Впечатления<span>{{ shelfCount('done') }}</span></button><button v-if="collection.canViewPlans" type="button" :aria-current="shelf === 'plan' ? 'page' : undefined" @click="changeShelf('plan')">Планы<span>{{ shelfCount('plan') }}</span></button></nav>
          <div v-if="shelfEntries.length" class="public-filters"><CatalogFilters v-model:search="search" v-model:date="dateFilter" v-model:year="yearFilter" :year-options="yearOptions" id-prefix="person" /></div>
        </div>
        <p v-if="!collection.canViewPlans" class="public-privacy">{{ preferences.settings.profilesOpen ? 'Планы скрыты владельцем.' : 'Планы доступны друзьям, если владелец разрешил их просмотр. Оценки впечатлений доступны всем.' }}</p>
        <div v-if="categories.length > 1" class="public-categories" role="group" aria-label="Категории"><BaseButton size="compact" :variant="category === 'all' ? 'primary' : 'secondary'" :aria-pressed="category === 'all'" @click="category = 'all'">Все<span class="filter-count">{{ shelfEntries.length }}</span></BaseButton><BaseButton v-for="item in categories" :key="item.value" size="compact" :variant="category === item.value ? 'primary' : 'secondary'" :aria-pressed="category === item.value" @click="category = item.value">{{ item.label }}<span class="filter-count">{{ item.count }}</span></BaseButton></div>
        <div v-if="shelfEntries.length" class="public-mobile-search">
          <BaseInput id="person-mobile-search" v-model="search" label="Поиск по названию" type="search" />
          <BaseButton size="compact" variant="secondary" :aria-pressed="dateFilterCount > 0" aria-haspopup="dialog" @click="filtersOpen = true"><BaseIcon icon="lucide:sliders-horizontal" /> {{ dateFilterCount ? `Фильтры · ${dateFilterCount}` : 'Фильтры' }}</BaseButton>
        </div>
        <!-- Как в своём каталоге: «Найдено» при поиске и сортировка в одной категории впечатлений. -->
        <div v-if="visibleEntries.length && (hasFilters || canSort)" class="public-results">
          <div class="public-results__summary">
            <p v-if="hasFilters" role="status">Найдено: {{ visibleEntries.length }}</p>
            <BaseButton
              v-if="canSort"
              class="public-sort"
              variant="text"
              :aria-label="sortOrder === 'rating' ? 'Сейчас по оценке. Сортировать по дате' : 'Сейчас по дате. Сортировать по оценке'"
              @click="sortOrder = sortOrder === 'rating' ? 'date' : 'rating'"
            ><BaseIcon icon="lucide:arrow-down-up" /> {{ sortOrder === 'rating' ? 'По оценке' : 'По дате' }}</BaseButton>
          </div>
          <BaseButton v-if="hasFilters" variant="text" rotate-icon @click="resetFilters"><BaseIcon icon="lucide:rotate-ccw" /> Сбросить</BaseButton>
        </div>
        <!-- Как в своей коллекции: впечатления по месяцам, планы «С датой» / «Когда захочется». -->
        <section v-for="group in shownGroups" :key="`${shelf}-${category}-${group.key}`" class="month-group">
          <div v-if="group.title" class="month-heading"><h2>{{ group.title }}</h2><span>{{ group.countLabel }}</span></div>
          <div class="entry-grid"><EntryCard v-for="entry in group.entries" :key="entry.id" :entry="entry" readonly :show-month="byRating" :note="invitationNote(entry)" @open="selectedEntry = entry"><template #actions>
          <BaseButton v-if="ownStatus(entry) === 'done'" size="dense" variant="secondary" disabled><BaseIcon icon="lucide:check" />Во впечатлениях</BaseButton>
          <template v-else>
            <BaseButton v-if="ownStatus(entry) === 'plan'" size="dense" variant="secondary" disabled><BaseIcon icon="lucide:check" />В планах</BaseButton>
            <BaseButton v-else size="dense" :loading="copyingId === entry.id" :disabled="busy" @click="copy(entry)"><BaseIcon icon="lucide:plus" />В мои планы</BaseButton>
            <BaseButton size="dense" variant="secondary" :disabled="busy" :aria-label="`Уже знакомо: «${entry.title}»`" @click="startKnown(entry)">Уже знакомо</BaseButton>
          </template>
        </template></EntryCard></div>
        </section>
        <div v-if="shownCount < visibleEntries.length" class="public-load-more"><BaseButton variant="secondary" @click="shownLimit += PAGE_SIZE">Показать ещё</BaseButton></div>
        <div v-if="!visibleEntries.length" class="social-empty"><h2>{{ hasFilters ? 'Ничего не нашли' : 'Здесь пока нет записей' }}</h2><BaseButton v-if="hasFilters" variant="secondary" @click="resetFilters">Сбросить поиск и фильтры</BaseButton></div>
      </template>
    </template>
    <SharedEntryDetails v-if="selectedEntry" :entry="selectedEntry" :own-status="ownStatus(selectedEntry)" allow-known :busy="busy" :error="error" @close="selectedEntry = undefined" @copy="copy(selectedEntry, $event)" @known="openKnown(selectedEntry)" @person="openPerson" />
    <KnownWorkModal v-if="knownEntry" :work="knownWork(knownEntry)" :submit="submitKnown(knownEntry)" :photos="knownPhotos(knownEntry)" @saved="knownSaved" @close="knownEntry = undefined" />
    <BaseModal v-if="filtersOpen" ref="filterModal" title="Фильтры" @close="filtersOpen = false">
      <CatalogFilters v-model:search="search" v-model:date="dateFilter" v-model:year="yearFilter" :year-options="yearOptions" id-prefix="person-mobile" stacked dates-only />
      <template #actions>
        <div class="modal__actions">
          <BaseButton variant="text" rotate-icon :disabled="!dateFilterCount" @click="dateFilter = ''; yearFilter = ''"><BaseIcon icon="lucide:rotate-ccw" /> Сбросить даты</BaseButton>
          <BaseButton @click="filterModal?.requestClose()">Показать записи · {{ visibleEntries.length }}</BaseButton>
        </div>
      </template>
    </BaseModal>
    <BaseToast v-if="toast" :message="toast" @close="toast = ''" />
  </section>
</template>
<script setup lang="ts">
import { vSlidingTabs } from '@/shared/directives/sliding-tabs'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { findPeople, loadPerson, requestFriend, acceptFriend, removeFriend, copyToPlans, markCollectionKnown, type PersonCollection, type RemoteEntry, type Work } from '@/api/social'
import { personName, type SocialPerson } from '@/entities/person'
import { CatalogFilters, EntryCard, EntryListSkeleton, catalogCategories, getCatalogCategory, getEntryFilterYears, getEntryPhotos, getPrimaryPhoto, groupEntries, matchesEntryDateFilter, type EntryStatus } from '@/entities/entry'
import { pluralize } from '@/shared/lib/plural'
import { reportAppError } from '@/shared/lib/app-error'
import { BaseButton, BaseIcon, BaseInput, BaseModal, BaseToast, VinylLoader } from '@/shared/ui'
import UserAvatar from '@/shared/ui/avatar/UserAvatar.vue'
import PersonActions from '@/pages/people/components/PersonActions.vue'
import { SharedEntryDetails } from '@/features/entry-sharing'
import { KnownWorkModal } from '@/features/known-work'
import { useSocialStore } from '@/stores/social'
import { usePreferencesStore } from '@/stores/preferences'
const props = defineProps<{ personId?: string }>()
const emit = defineEmits<{ person: [id: string] }>()
const social = useSocialStore(), preferences = usePreferencesStore()
const tab = ref('search'), query = ref<string | number>('')
const users = ref<SocialPerson[]>([]), counts = ref({ friends: 0, requests: 0, outgoing: 0 }), nextCursor = ref<string | null>(null)
const loading = ref(false), loadingMore = ref(false), profileLoading = ref(false), busy = ref(false), error = ref(''), toast = ref('')
const selectedId = ref(''), collection = ref<PersonCollection>(), shelf = ref<'done' | 'plan'>('done'), selectedEntry = ref<RemoteEntry>()
const busyPersonId = ref(''), busyAction = ref('')
const copyingId = ref(''), knownEntry = ref<RemoteEntry>(), knownOwnerId = ref(''), category = ref('all')
// Поиск и фильтры по датам — как в своей коллекции, но по уже загруженным записям, без запросов.
const search = ref<string | number>(''), dateFilter = ref<string | string[]>(''), yearFilter = ref('')
const filtersOpen = ref(false), filterModal = ref<InstanceType<typeof BaseModal>>()
// Что уже есть у меня: сервер присылает при загрузке, после действий обновляем на месте.
const owned = ref(new Map<string, 'done' | 'plan'>())
let version = 0, profileVersion = 0, timer: ReturnType<typeof setTimeout> | undefined
const tabs = computed(() => [{ value: 'search', label: 'Поиск', count: undefined }, { value: 'friends', label: 'Друзья', count: counts.value.friends }, { value: 'requests', label: 'Заявки', count: counts.value.requests || undefined }])
const emptyTitle = computed(() => query.value ? 'Никого не нашли' : tab.value === 'requests' ? 'Заявок нет' : tab.value === 'friends' ? 'Здесь будут твои друзья' : 'Пока здесь никого')
const emptyText = computed(() => query.value ? 'Попробуй другое имя или ник.' : tab.value === 'search' ? 'Когда появятся другие участники, они будут в этом списке.' : 'Найди кого-нибудь через поиск и загляни в коллекцию.')
// Во вкладке заявок сначала ждущие ответа, затем отправленные — с подзаголовками.
const sortedUsers = computed(() => tab.value !== 'requests' ? users.value : [...users.value].sort((a, b) => Number(a.request !== 'incoming') - Number(b.request !== 'incoming')))
function requestHeading(index: number) {
  if (tab.value !== 'requests') return ''
  const current = sortedUsers.value[index]?.request, previous = sortedUsers.value[index - 1]?.request
  if (current === previous) return ''
  return current === 'incoming' ? 'Ждут твоего ответа' : 'Отправленные заявки'
}
const shelfEntries = computed(() => collection.value?.entries.filter(entry => entry.status === shelf.value) ?? [])
const entryCategory = (entry: RemoteEntry) => getCatalogCategory(entry.type, entry.customCategoryId)
// Как в своей коллекции: фильтр по категориям, только те, что есть на полке.
const categories = computed(() => {
  const present = new Map(shelfEntries.value.map(entry => [entryCategory(entry), entry]))
  const count = (key: string) => shelfEntries.value.filter(entry => entryCategory(entry) === key).length
  const builtIn = catalogCategories.filter(item => present.has(item.value)).map(item => ({ ...item, count: count(item.value) }))
  const custom = [...present].filter(([key]) => key.startsWith('custom:')).map(([value, entry]) => ({ value, label: entry.customCategoryName ?? 'Своя категория', count: count(value) })).sort((a, b) => a.label.localeCompare(b.label, 'ru'))
  return [...builtIn, ...custom]
})
const yearOptions = computed(() => getEntryFilterYears(shelfEntries.value).map(year => ({ value: year, label: year })))
const searchNeedle = computed(() => String(search.value).trim().toLocaleLowerCase('ru'))
const dateFilterCount = computed(() => Number(!!dateFilter.value.length) + Number(!!yearFilter.value))
const hasFilters = computed(() => !!searchNeedle.value || dateFilterCount.value > 0)
function resetFilters() { search.value = ''; dateFilter.value = ''; yearFilter.value = '' }
const visibleEntries = computed(() => shelfEntries.value.filter(entry =>
  (category.value === 'all' || entryCategory(entry) === category.value)
  && (!searchNeedle.value || entry.title.toLocaleLowerCase('ru').includes(searchNeedle.value))
  && (!dateFilterCount.value || matchesEntryDateFilter(entry, dateFilter.value, yearFilter.value))))
// Сортировка как в своём каталоге: только впечатления одной категории; по оценке — один список без месяцев.
// Выбор сохраняется между категориями и друзьями до перезагрузки.
const sortOrder = ref<'date' | 'rating'>('date')
const canSort = computed(() => shelf.value === 'done' && category.value !== 'all')
const byRating = computed(() => canSort.value && sortOrder.value === 'rating')
const groups = computed(() => groupEntries(visibleEntries.value, shelf.value, byRating.value).map(group => ({
  ...group,
  countLabel: pluralize(group.entries.length, ['запись', 'записи', 'записей']),
})))
// Длинную коллекцию показываем частями, чтобы до футера можно было долистать.
// Впечатления — целыми месяцами (месяц не обрывается), планы и список по оценке — по записям.
const PAGE_SIZE = 24
const shownLimit = ref(PAGE_SIZE)
const shownGroups = computed(() => {
  let left = shownLimit.value
  const result: typeof groups.value = []
  for (const group of groups.value) {
    if (left <= 0) break
    const entries = shelf.value === 'done' && !byRating.value ? group.entries : group.entries.slice(0, left)
    result.push({ ...group, entries })
    left -= entries.length
  }
  return result
})
const shownCount = computed(() => shownGroups.value.reduce((sum, group) => sum + group.entries.length, 0))
watch([shelf, category, search, dateFilter, yearFilter, selectedId, sortOrder], () => { shownLimit.value = PAGE_SIZE })
const shelfCount = (status: EntryStatus) => collection.value?.entries.filter(entry => entry.status === status).length ?? 0
// Приглашение видно прямо в карточке, а действия из коллекции на него отвечают (сервер закрывает его).
const answered = ref(new Set<string>())
const invitationNote = (entry: RemoteEntry) =>
  !entry.invitation || answered.value.has(entry.id) || ownStatus(entry) ? undefined
    : entry.invitation.kind === 'plan' ? 'Тебя позвали вместе' : 'Тебя отметили в «С кем»'
// Карточка приглашения в «Уведомлениях» уходит вместе с ответом.
function invitationAnswered(entry: RemoteEntry) {
  if (!entry.invitation || answered.value.has(entry.id)) return
  answered.value.add(entry.id)
  social.answer(entry.invitation.id, false)
}
const ownStatus = (entry: RemoteEntry) => owned.value.get(entry.id) ?? entry.ownStatus ?? null
function changeShelf(value: 'done' | 'plan') { shelf.value = value; category.value = 'all'; resetFilters() }
const knownWork = (entry: RemoteEntry): Work => ({ type: entry.type, title: entry.title, artist: entry.artist ?? null, author: entry.author ?? null, director: entry.director ?? null, genre: entry.genre ?? null, customCategoryName: entry.customCategoryName ?? null })
// Владельца запоминаем в момент открытия окна: адрес профиля может смениться, пока окно открыто.
function startKnown(entry: RemoteEntry) { knownOwnerId.value = selectedId.value; knownEntry.value = entry }
// Фото друга идут в форму вместе с названием — как при добавлении в планы.
function knownPhotos(entry: RemoteEntry) {
  const photos = getEntryPhotos(entry)
  return { photos, primaryPhotoIndex: Math.max(0, photos.indexOf(getPrimaryPhoto(entry) ?? '')) }
}
function openKnown(entry: RemoteEntry) { selectedEntry.value = undefined; startKnown(entry) }
// Окно закрывается раньше события «saved», поэтому запись запоминаем здесь, а не в нём.
const submitKnown = (entry: RemoteEntry) => async (draft: Parameters<typeof markCollectionKnown>[2]) => {
  if (!knownOwnerId.value) {
    const message = 'Не получилось понять, чья это запись. Открой профиль заново и попробуй ещё раз.'
    reportAppError(message)
    throw Object.assign(new Error(message), { reported: true })
  }
  const result = await markCollectionKnown(knownOwnerId.value, entry.id, draft)
  owned.value.set(entry.id, 'done')
  invitationAnswered(entry)
  return result
}
async function knownSaved() {
  knownEntry.value = undefined
  await social.catalogChanged()
  toast.value = 'Впечатление добавлено в твою коллекцию'
}
async function load(more = false) {
  if (more && loadingMore.value) return
  const current = ++version
  if (more) loadingMore.value = true
  else loading.value = true
  error.value = ''
  try { const result = await findPeople(tab.value, String(query.value), more ? nextCursor.value ?? undefined : undefined); if (current !== version) return; users.value = more ? [...users.value, ...result.users] : result.users; counts.value = result.counts; nextCursor.value = result.nextCursor }
  catch (cause) { if (current === version) error.value = cause instanceof Error ? cause.message : 'Не удалось найти людей' }
  finally { if (current === version) { loading.value = false; loadingMore.value = false } }
}
async function loadProfile() {
  const current = ++profileVersion, id = selectedId.value
  profileLoading.value = true; error.value = ''
  try { const result = await loadPerson(id); if (current === profileVersion && selectedId.value === id) { collection.value = result; if (!result.canViewPlans) shelf.value = 'done' } }
  catch (cause) { if (current === profileVersion) { collection.value = undefined; error.value = cause instanceof Error ? cause.message : 'Не удалось загрузить коллекцию' } }
  finally { if (current === profileVersion) profileLoading.value = false }
}
// Окна записи принадлежат открытому профилю: при смене профиля закрываем их,
// иначе действие уйдёт с пустым или чужим владельцем (так «Уже знакомо» падало с /people//entries/…).
function closeEntryWindows() { selectedEntry.value = undefined; knownEntry.value = undefined; knownOwnerId.value = '' }
function openPerson(id: string) { closeEntryWindows(); selectedId.value = id; shelf.value = 'done'; category.value = 'all'; resetFilters(); owned.value = new Map(); answered.value = new Set(); void loadProfile() }
function closePerson() { closeEntryWindows(); selectedId.value = ''; collection.value = undefined; error.value = ''; void load() }
// Открытый профиль — часть адреса (/people/<id>); «Назад» в браузере возвращает к списку.
watch(selectedId, id => emit('person', id))
watch(() => props.personId, id => { if ((id ?? '') === selectedId.value) return; if (id) openPerson(id); else closePerson() })
async function act(person: SocialPerson, action: 'accept' | 'remove' | 'request') {
  if (busy.value) return
  busy.value = true; busyPersonId.value = person.id; busyAction.value = action; error.value = ''
  try {
    if (action === 'request') await requestFriend(person.id)
    else if (action === 'accept') await acceptFriend(person.id)
    else await removeFriend(person.id)
    if (selectedId.value) await loadProfile()
    else await load()
    await social.load()
    toast.value = action === 'accept' ? 'Теперь вы друзья' : action === 'request' ? 'Заявка отправлена' : 'Связи обновлены'
  } catch (cause) { error.value = cause instanceof Error ? cause.message : 'Не удалось сохранить изменение' }
  finally { busy.value = false; busyPersonId.value = ''; busyAction.value = '' }
}
async function copy(entry: RemoteEntry, withPhotos = true) {
  if (busy.value || !selectedId.value) return
  busy.value = true; copyingId.value = entry.id; error.value = ''
  try { const result = await copyToPlans(selectedId.value, entry.id, withPhotos); owned.value.set(entry.id, result.status); invitationAnswered(entry); selectedEntry.value = undefined; await social.catalogChanged(); toast.value = !result.categoryEnabled ? 'План добавлен. Его категория выключена в настройках.' : result.created ? 'Добавлено в планы. Источник сохранён.' : 'Эта запись уже есть в твоей коллекции.' }
  catch (cause) { error.value = cause instanceof Error ? cause.message : 'Не удалось добавить в планы' }
  finally { busy.value = false; copyingId.value = '' }
}
watch([tab, query], () => { clearTimeout(timer); ++version; loadingMore.value = false; timer = setTimeout(() => void load(), 250) })
onMounted(() => { if (props.personId) openPerson(props.personId); else void load() })
// Окно фильтров — только телефонное: на широком экране поля уже на странице.
const mobileQuery = window.matchMedia('(max-width: 768px)')
const closeFiltersOnDesktop = () => { if (!mobileQuery.matches) filtersOpen.value = false }
onMounted(() => mobileQuery.addEventListener('change', closeFiltersOnDesktop))
onBeforeUnmount(() => mobileQuery.removeEventListener('change', closeFiltersOnDesktop))
onBeforeUnmount(() => { clearTimeout(timer); version++; profileVersion++ })
defineExpose({ openPerson, canLeave: () => !busy.value && !knownEntry.value })
</script>
<style scoped lang="scss" src="@/styles/social/people-page.scss"></style>
