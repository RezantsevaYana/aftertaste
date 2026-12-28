<template>
  <section class="recommendations-page">
    <div class="social-heading">
      <h1>Уведомления</h1>
      <p>Советы друзей, отметки «С кем», заявки в друзья и ответы на твои советы.</p>
    </div>
    <nav v-sliding-tabs class="social-tabs" aria-label="Виды уведомлений">
      <button
        v-for="item in tabs"
        :key="item.value"
        type="button"
        :aria-current="tab === item.value ? 'page' : undefined"
        @click="tab = item.value"
      >
        {{ item.label }}<span v-if="item.count">{{ item.count }}</span>
      </button>
    </nav>
    <div
      v-if="social.loading && !social.ready"
      class="social-loading"
      role="status"
    >
      <VinylLoader />Загружаем уведомления…
    </div>
    <p v-if="social.error || error" class="social-error" role="alert">
      {{ error || social.error }}
      <button type="button" @click="social.load()">Попробовать снова</button>
    </p>

    <!-- Отметки «С кем»: приглашения мне и ответы на мои отметки. -->
    <div v-if="social.ready && tab === 'joint'" class="recommendations-list">
      <!-- Приглашения и ответы одной лентой: новое сверху. -->
      <template v-for="item in jointItems" :key="item.id">
        <CompanionInvitationCard
          v-if="item.kind === 'invitation'"
          :invitation="item.invitation"
          @person="emit('person', $event)"
          @changed="invitationChanged"
          @editing="setEditing"
        />
        <SocialEventRow
          v-else
          :event="item.event"
          :fresh="fresh.has(item.event.id)"
          @person="emit('person', $event)"
        />
      </template>
      <div v-if="!social.invitations.length && !jointEvents.length" class="social-empty">
        <h2>Пока нет отметок</h2>
        <p>
          Когда друг отметит тебя в «С кем», здесь появится приглашение:
          в свой план — чтобы пойти вместе, или добавить совместное впечатление.
        </p>
      </div>
    </div>

    <!-- Друзья: входящие заявки и принятые мои заявки. -->
    <div v-else-if="social.ready && tab === 'friends'" class="recommendations-list">
      <!-- Заявки и ответы на мои заявки одной лентой: новое сверху. -->
      <template v-for="item in friendItems" :key="item.id">
        <article v-if="item.kind === 'request'" class="recommendation friend-request">
          <button type="button" class="recommendation-person" @click="emit('person', item.request.person.id)">
            <UserAvatar :avatar="item.request.person.avatar" :first-name="item.request.person.firstName" :last-name="item.request.person.lastName" size="medium" />
            <span><strong>{{ personName(item.request.person) }}</strong><small>@{{ item.request.person.handle }} · {{ formatDay(item.request.createdAt) }}</small></span>
          </button>
          <p class="social-event-text">Хочет добавить тебя в друзья. {{ preferences.settings.profilesOpen ? 'Друзья могут присылать советы и отмечать друг друга в «С кем».' : 'Друзья видят открытые им рецензии и могут присылать советы.' }}</p>
          <div class="recommendation-actions">
            <BaseButton size="compact" :loading="busyId === item.request.person.id && accepting" :disabled="!!busyId" @click="answerRequest(item.request.person.id, true)">Принять</BaseButton>
            <BaseButton size="compact" variant="secondary" :loading="busyId === item.request.person.id && !accepting" :disabled="!!busyId" @click="answerRequest(item.request.person.id, false)">Отклонить</BaseButton>
          </div>
        </article>
        <SocialEventRow
          v-else
          :event="item.event"
          :fresh="fresh.has(item.event.id)"
          @person="emit('person', $event)"
        />
      </template>
      <div v-if="!social.requests.length && !friendEvents.length" class="social-empty">
        <h2>Новых заявок нет</h2>
        <p>Здесь появятся заявки в друзья и ответы на твои заявки.</p>
        <BaseButton variant="secondary" @click="emit('people')">Найти людей</BaseButton>
      </div>
    </div>

    <!-- Отправленные советы со статусом ответа. -->
    <div v-else-if="social.ready && tab === 'sent'" class="recommendations-list">
      <article
        v-for="item in sentItems"
        :key="item.id"
        class="recommendation"
        :class="{ 'recommendation--fresh': fresh.has(item.id) }"
      >
        <button type="button" class="recommendation-person" @click="emit('person', item.person.id)">
          <UserAvatar :avatar="item.person.avatar" :first-name="item.person.firstName" :last-name="item.person.lastName" size="medium" />
          <span><small>Кому</small><strong>{{ personName(item.person) }}</strong><small>{{ item.dateLabel }}</small></span>
        </button>
        <div class="recommended-work">
          <EntryImage :type="item.work.type" :photo="item.cover" />
          <div>
            <h2>{{ item.work.title }}</h2>
            <p>{{ item.description }}</p>
            <p v-if="item.note" class="recommendation-note">{{ item.note }}</p>
          </div>
        </div>
        <div class="sent-status-block">
          <span class="sent-status" :class="`sent-status--${item.status}`">
            <span v-if="fresh.has(item.id)" class="sent-status__new">Новое</span>{{ statusLabel(item) }}
          </span>
          <BaseButton
            v-if="item.status === 'declined'"
            size="compact"
            variant="secondary"
            :loading="busyId === item.id"
            :disabled="!!busyId"
            @click="resend(item)"
          >Отправить снова</BaseButton>
        </div>
      </article>
      <div v-if="!sentItems.length && !social.error" class="social-empty">
        <h2>Здесь появятся твои советы</h2>
        <p>Открой свою запись и выбери «Порекомендовать».</p>
        <BaseButton variant="secondary" @click="emit('catalog')">Моя коллекция</BaseButton>
      </div>
    </div>

    <!-- Входящие советы. -->
    <div v-else-if="social.ready" class="recommendations-list">
      <article v-for="item in incomingItems" :key="item.id" class="recommendation">
        <button type="button" class="recommendation-person" @click="emit('person', item.person.id)">
          <UserAvatar :avatar="item.person.avatar" :first-name="item.person.firstName" :last-name="item.person.lastName" size="medium" />
          <span>
            <strong>{{ personName(item.person) }}</strong>
            <small>{{ item.dateLabel }}</small>
            <small v-if="item.senderEntry?.rating" class="recommendation-score">Оценка: {{ item.senderEntry.rating }}/{{ RATING_MAX }}</small>
          </span>
        </button>
        <div class="recommended-work">
          <EntryImage :type="item.work.type" :photo="item.cover" />
          <div>
            <h2>{{ item.work.title }}</h2>
            <p>{{ item.description }}</p>
            <p v-if="item.note" class="recommendation-note">{{ item.note }}</p>
            <button
              v-if="item.senderEntry"
              type="button"
              class="recommendation-open"
              :disabled="!!busyId"
              @click="openSenderEntry(item)"
            >{{ openingId === item.id ? 'Открываем…' : 'Посмотреть запись' }}</button>
          </div>
        </div>
        <div class="recommendation-actions">
          <BaseButton
            v-if="item.ownStatus !== 'done'"
            size="compact"
            :loading="busyId === item.id && action === 'accept'"
            :disabled="!!busyId"
            @click="handle(item.id, 'accept')"
          >Добавить в планы</BaseButton>
          <BaseButton
            size="compact"
            :variant="item.ownStatus === 'done' ? 'primary' : 'secondary'"
            :loading="busyId === item.id && action === 'known'"
            :disabled="!!busyId"
            @click="markKnown(item)"
          >Уже знакомо</BaseButton>
          <BaseButton
            size="compact"
            variant="secondary"
            :loading="busyId === item.id && action === 'decline'"
            :disabled="!!busyId"
            @click="handle(item.id, 'decline')"
          >Отклонить</BaseButton>
        </div>
      </article>
      <div v-if="!incomingItems.length && !social.error" class="social-empty">
        <h2>Новых советов пока нет</h2>
        <p>Здесь появятся советы твоих друзей.</p>
        <BaseButton variant="secondary" @click="emit('people')">Найти людей</BaseButton>
      </div>
    </div>

    <KnownWorkModal
      v-if="knownItem"
      :work="knownItem.work"
      :submit="draft => markRecommendationKnown(knownItem!.id, draft)"
      :photos="knownPhotos"
      @saved="knownSaved"
      @close="knownItem = undefined; knownPhotos = undefined"
    />
    <SharedEntryDetails
      v-if="openedEntry"
      :entry="openedEntry.entry"
      :busy="!!busyId"
      :error="error"
      @close="openedEntry = undefined"
      @copy="acceptOpened"
      @person="emit('person', $event)"
    />
    <BaseToast v-if="toast" :message="toast" @close="toast = ''" />
  </section>
</template>
<script setup lang="ts">
import { vSlidingTabs } from '@/shared/directives/sliding-tabs'
import { computed, onMounted, ref, watch } from 'vue'
import { useSocialStore, eventScope } from '@/stores/social'
import { usePreferencesStore } from '@/stores/preferences'
import {
  acceptFriend,
  acceptRecommendation,
  dismissRecommendation,
  loadEntryLink,
  markRecommendationKnown,
  removeFriend,
  sendRecommendation,
  type Recommendation,
  type RemoteEntry,
  type SeenScope,
  type SentRecommendation,
  type Work,
} from '@/api/social'
import { personName } from '@/entities/person'
import CompanionInvitationCard from '@/pages/recommendations/components/CompanionInvitationCard.vue'
import { KnownWorkModal } from '@/features/known-work'
import SocialEventRow from '@/pages/recommendations/components/SocialEventRow.vue'
import { contentTypes, EntryImage, RATING_MAX, getEntryPhotos, getPrimaryPhoto, type EntryDraft } from '@/entities/entry'
import { SharedEntryDetails } from '@/features/entry-sharing'
import { BaseButton, BaseToast, VinylLoader } from '@/shared/ui'
import UserAvatar from '@/shared/ui/avatar/UserAvatar.vue'

type Tab = 'incoming' | 'joint' | 'friends' | 'sent'
const emit = defineEmits<{
  person: [id: string]
  people: []
  catalog: []
}>()
const social = useSocialStore(), preferences = usePreferencesStore()
const firstWithNews = (['incoming', 'joint', 'friends', 'sent'] as const).find(key => social.counts[key] > 0)
const tab = ref<Tab>(firstWithNews ?? 'incoming')
const tabs = computed(() => [
  { value: 'incoming' as const, label: 'Советы', count: social.counts.incoming },
  { value: 'joint' as const, label: 'Отметки', count: social.counts.joint },
  { value: 'friends' as const, label: 'Друзья', count: social.counts.friends },
  { value: 'sent' as const, label: 'Мои советы', count: social.counts.sent },
])

// Новые события подсвечиваются до ухода со страницы, хотя на сервере уже отмечены просмотренными.
const fresh = ref(new Set<string>())
function markTabSeen() {
  if (tab.value === 'incoming') return
  const scope: SeenScope = tab.value
  for (const event of social.events) if (!event.seen && eventScope(event) === scope) fresh.value.add(event.id)
  void social.markSeen(scope)
}
watch([tab, () => social.events], markTabSeen, { immediate: true })

const editing = ref(new Set<string>())
function setEditing(id: string, open: boolean) {
  if (open) editing.value.add(id)
  else editing.value.delete(id)
}
// Карточка уходит сразу после ответа сервера; каталог и счётчики догоняют в фоне.
function invitationChanged(result: 'impression' | 'plan' | 'declined', id: string) {
  social.answer(id, result !== 'declined')
  toast.value = result === 'impression'
    ? 'Впечатление добавлено в твою коллекцию'
    : result === 'plan'
      ? 'Добавлено в твои планы'
      : 'Приглашение отклонено'
}
const accepting = ref(false)
const busyId = ref(''),
  openingId = ref(''),
  error = ref(''),
  toast = ref('')
const action = ref<'accept' | 'known' | 'decline'>()
const knownItem = ref<Recommendation>()
const knownPhotos = ref<Pick<EntryDraft, 'photos' | 'primaryPhotoIndex'>>()
const openedEntry = ref<{ recommendationId: string; entry: RemoteEntry }>()

const formatDay = (value: string) =>
  new Date(value).toLocaleDateString('ru', { day: 'numeric', month: 'long' })
const describe = (work: Work) =>
  [
    work.type === 'custom'
      ? work.customCategoryName
      : contentTypes.find((type) => type.value === work.type)?.singular,
    work.author || work.artist || work.director,
  ]
    .filter(Boolean)
    .join(' · ')
const decorate = <T extends Recommendation>(item: T) => ({
  ...item,
  dateLabel: formatDay(item.createdAt),
  description: describe(item.work),
})
const incomingItems = computed(() => social.incoming.map(decorate))
// Новое сверху: свежие ответы, затем по последнему событию — ответу друга или отправке совета.
const time = (value: string) => new Date(value).getTime()
const sentItems = computed(() =>
  social.sent.map(decorate).sort((a, b) =>
    Number(fresh.value.has(b.id)) - Number(fresh.value.has(a.id))
    || time(b.handledAt ?? b.createdAt) - time(a.handledAt ?? a.createdAt),
  ),
)
const newestFirst = <T extends { createdAt: string }>(items: T[]) => items.sort((a, b) => time(b.createdAt) - time(a.createdAt))
const friendEvents = computed(() => social.events.filter(event => event.kind === 'friend'))
const jointEvents = computed(() => social.events.filter(event => eventScope(event) === 'joint'))
const friendItems = computed(() => newestFirst([
  ...social.requests.map(request => ({ kind: 'request' as const, id: `request:${request.person.id}`, createdAt: request.createdAt, request })),
  ...friendEvents.value.map(event => ({ kind: 'event' as const, id: event.id, createdAt: event.createdAt, event })),
]))
const jointItems = computed(() => newestFirst([
  ...social.invitations.map(invitation => ({ kind: 'invitation' as const, id: invitation.id, createdAt: invitation.createdAt, invitation })),
  ...jointEvents.value.map(event => ({ kind: 'event' as const, id: event.id, createdAt: event.createdAt, event })),
]))

function statusLabel(item: SentRecommendation) {
  if (item.status === 'pending') return 'Ждёт ответа'
  if (item.status === 'accepted') return `В планах · ${formatDay(item.handledAt ?? item.createdAt)}`
  const rating = item.rating ? ` · ${item.rating}/${RATING_MAX}` : ''
  if (item.status === 'completed') return `Теперь во впечатлениях${rating}`
  if (item.status === 'known') return `Уже знакомо${rating}`
  if (item.status === 'declined') return 'Отклонено'
  if (item.status === 'unfriended') return 'Вы больше не друзья'
  return 'Закрыто'
}

async function handle(id: string, answer: 'accept' | 'known' | 'decline', withPhotos = true) {
  if (busyId.value) return
  busyId.value = id
  action.value = answer
  error.value = ''
  try {
    if (answer === 'accept') {
      const result = await acceptRecommendation(id, withPhotos)
      toast.value = !result.categoryEnabled
        ? 'План добавлен. Его категория выключена в настройках.'
        : result.created
          ? 'Добавлено в планы. В карточке видно, кто посоветовал.'
          : 'Запись уже есть в твоей коллекции.'
    } else if (answer === 'known') {
      await markRecommendationKnown(id)
      toast.value = 'Друг увидит, что это тебе уже знакомо.'
    } else {
      await dismissRecommendation(id)
      toast.value = 'Совет отклонён'
    }
    openedEntry.value = undefined
    social.answer(id, answer === 'accept')
  } catch (cause) {
    error.value =
      cause instanceof Error
        ? cause.message
        : 'Не удалось обработать рекомендацию'
  } finally {
    busyId.value = ''
  }
}
// Своё впечатление уже есть — отвечаем сразу, иначе сначала форма.
async function markKnown(item: Recommendation) {
  if (busyId.value) return
  if (item.ownStatus === 'done') return void handle(item.id, 'known')
  busyId.value = item.id
  action.value = 'known'
  try {
    knownPhotos.value = await senderPhotos(item)
    knownItem.value = item
  } finally {
    busyId.value = ''
  }
}
// Фото отправителя сразу в форме (2026-12-28), как в коллекции друга и в «С кем».
// Читаются из его записи сейчас: недоступна или фото скрыты — форма без фото.
async function senderPhotos(item: Recommendation): Promise<Pick<EntryDraft, 'photos' | 'primaryPhotoIndex'>> {
  if (!item.senderEntry) return { photos: [] }
  try {
    const link = await loadEntryLink(item.senderEntry.id, { silent: true })
    if (link.owned) return { photos: [] }
    const photos = getEntryPhotos(link.entry)
    return { photos, primaryPhotoIndex: Math.max(0, photos.indexOf(getPrimaryPhoto(link.entry) ?? '')) }
  } catch {
    // Без фото — не повод не дать добавить впечатление.
    return { photos: [] }
  }
}
function knownSaved() {
  const id = knownItem.value?.id
  knownItem.value = undefined
  knownPhotos.value = undefined
  toast.value = 'Впечатление добавлено в твою коллекцию'
  if (id) social.answer(id, true)
}
async function openSenderEntry(item: Recommendation) {
  if (!item.senderEntry || busyId.value) return
  busyId.value = openingId.value = item.id
  error.value = ''
  try {
    const link = await loadEntryLink(item.senderEntry.id)
    if (!link.owned) openedEntry.value = { recommendationId: item.id, entry: link.entry }
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Не удалось открыть запись'
  } finally {
    busyId.value = openingId.value = ''
  }
}
function acceptOpened(withPhotos: boolean) {
  if (openedEntry.value) void handle(openedEntry.value.recommendationId, 'accept', withPhotos)
}
async function answerRequest(personId: string, accept: boolean) {
  if (busyId.value) return
  busyId.value = personId
  accepting.value = accept
  error.value = ''
  try {
    if (accept) await acceptFriend(personId)
    else await removeFriend(personId)
    toast.value = accept ? 'Теперь вы друзья' : 'Заявка отклонена'
    await social.load()
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Не удалось ответить на заявку'
  } finally {
    busyId.value = ''
  }
}
async function resend(item: SentRecommendation) {
  if (busyId.value) return
  busyId.value = item.id
  error.value = ''
  try {
    await sendRecommendation(item.entryId, [item.person.id], item.note)
    toast.value = 'Совет отправлен снова'
    await social.load()
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Не удалось отправить совет'
  } finally {
    busyId.value = ''
  }
}
onMounted(() => void social.load())
defineExpose({ canLeave: () => !busyId.value && !knownItem.value && !editing.value.size })
</script>
<style
  scoped
  lang="scss"
  src="@/styles/social/recommendations-page.scss"
></style>
