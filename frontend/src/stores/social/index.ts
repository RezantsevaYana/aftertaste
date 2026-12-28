import { usePreferencesStore } from '@/stores/preferences'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import {
  loadRecommendations,
  loadCompanionInvitations,
  loadNotifications,
  markNotificationsSeen,
  type CompanionInvitation,
  type FriendRequest,
  type Recommendation,
  type SeenScope,
  type SentRecommendation,
  type SocialEvent,
} from '@/api/social'

// Раздел уведомлений, к которому относится событие.
export const eventScope = (event: SocialEvent): SeenScope =>
  event.kind === 'friend' ? 'friends' : event.kind === 'companion' || event.kind === 'joint_plan' ? 'joint' : 'sent'

export const useSocialStore = defineStore('social', () => {
  const preferences = usePreferencesStore()
  const invitations = ref<CompanionInvitation[]>([])
  const incoming = ref<Recommendation[]>([])
  const sent = ref<SentRecommendation[]>([])
  const requests = ref<FriendRequest[]>([])
  const events = ref<SocialEvent[]>([])
  const ready = ref(false)
  const loading = ref(false)
  const error = ref('')
  const catalogRevision = ref(0)
  const unseen = (scope: SeenScope) => events.value.filter(event => !event.seen && eventScope(event) === scope).length
  const counts = computed(() => ({
    incoming: incoming.value.length,
    joint: invitations.value.length + unseen('joint'),
    friends: requests.value.length + unseen('friends'),
    sent: unseen('sent'),
  }))
  const count = computed(() => counts.value.incoming + counts.value.joint + counts.value.friends + counts.value.sent)
  let generation = 0
  // Отвеченные совет или приглашение убираем сразу, не дожидаясь перезагрузки списка;
  // запрос, начатый до ответа, не должен вернуть карточку.
  const answered = new Set<string>()
  let reloadQueued = false
  function reset() {
    generation++
    answered.clear()
    reloadQueued = false
    invitations.value = []
    incoming.value = []
    sent.value = []
    requests.value = []
    events.value = []
    ready.value = false
    loading.value = false
    error.value = ''
    catalogRevision.value = 0
  }
  async function load() {
    // Пока идёт загрузка, повторную не теряем: она начнётся сразу после текущей.
    if (loading.value) {
      reloadQueued = true
      return
    }
    const current = generation
    loading.value = true
    error.value = ''
    try {
      const [result, joint, notifications] = await Promise.all([
        loadRecommendations(),
        loadCompanionInvitations(),
        loadNotifications(),
      ])
      if (current === generation) {
        invitations.value = joint.filter(item => !answered.has(item.id))
        incoming.value = result.incoming.filter(item => !answered.has(item.id))
        sent.value = result.sent
        requests.value = notifications.requests
        events.value = notifications.events
        ready.value = true
      }
    } catch (cause) {
      if (current === generation)
        error.value =
          cause instanceof Error
            ? cause.message
            : 'Не удалось загрузить уведомления'
    } finally {
      if (current === generation) {
        loading.value = false
        if (reloadQueued) {
          reloadQueued = false
          void load()
        }
      }
    }
  }
  /**
   * Сервер уже принял ответ: карточка уходит сразу, счётчики и каталог обновляются в фоне.
   * catalog — ответ добавил запись в коллекцию.
   */
  function answer(id: string, catalog: boolean) {
    answered.add(id)
    incoming.value = incoming.value.filter(item => item.id !== id)
    invitations.value = invitations.value.filter(item => item.id !== id)
    if (catalog) void catalogChanged()
    void load()
  }
  /** Отмечает события раздела просмотренными; подсветку новых страница держит сама. */
  async function markSeen(scope: SeenScope) {
    if (!events.value.some(event => !event.seen && eventScope(event) === scope)) return
    events.value = events.value.map(event => eventScope(event) === scope ? { ...event, seen: true } : event)
    sent.value = scope === 'sent' ? sent.value.map(item => ({ ...item, seen: true })) : sent.value
    try { await markNotificationsSeen(scope) }
    catch { /* Счётчик вернётся при следующей загрузке; просмотр не должен показывать ошибку. */ }
  }
  async function catalogChanged() {
    const current = generation
    await preferences.load()
    if (current === generation) catalogRevision.value++
  }
  return {
    invitations,
    incoming,
    sent,
    requests,
    events,
    ready,
    loading,
    error,
    count,
    counts,
    catalogRevision,
    reset,
    load,
    markSeen,
    catalogChanged,
    answer,
  }
})
