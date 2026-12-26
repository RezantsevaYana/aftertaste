<template>
  <AppLayout
    :auth-screen="!auth.user || !!resetToken || onboardingVisible"
    :onboarding="onboardingVisible"
    :active-page="page"
    :active-section="activeSection"
    @navigate="openSocialPage"
    @profile="openProfile()"
    @catalog="openCatalog"
    @logout="logout"
  >
    <p
      v-if="auth.ready && !auth.user && linkedEntryId"
      class="entry-login-notice"
      role="status"
    >
      Войди, чтобы открыть запись по ссылке.
    </p>
    <div v-if="!auth.ready" class="auth-status" role="status">
      <VinylLoader /> Проверяем сессию…
    </div>
    <ErrorPage
      v-else-if="auth.error && !auth.user"
      :status="500"
      embedded
      @retry="auth.restore"
    />
    <AuthPage
      v-else-if="resetToken"
      ref="resetPage"
      :key="resetToken"
      :reset-token="resetToken"
      @reset-done="finishReset"
    />
    <div
      v-else-if="auth.user && !preferences.ready"
      class="auth-status"
      role="status"
    >
      <template v-if="preferences.error"
        ><p role="alert">{{ preferences.error }}</p>
        <BaseButton @click="preferences.load"
          >Попробовать снова</BaseButton
        ></template
      >
      <template v-else><VinylLoader /> Загружаем настройки…</template>
    </div>
    <OnboardingPage
      v-else-if="auth.user && onboardingVisible"
      :finishing="finishingOnboarding"
      :error="onboardingError"
      :replay="replayingOnboarding"
      @finish="finishOnboarding"
    />
    <div v-else-if="auth.user" class="page-stage">
      <Transition name="page-motion" :css="!nativePageTransitions"
        ><div
          class="page-screen"
          v-show="page === 'catalog'"
          :key="`catalog-${auth.user.id}`"
        >
          <CatalogPage
            ref="catalogPage"
            v-model:section="activeSection"
            @categories="openProfile('categories')"
            @person="openPerson"
          /></div
      ></Transition>
      <Transition name="page-motion" :css="!nativePageTransitions"
        ><PeoplePage
          class="page-screen"
          v-if="page === 'people'"
          ref="peoplePage"
          :key="`people-${auth.user.id}`"
          :person-id="personId"
          @person="personId = $event"
      /></Transition>
      <Transition name="page-motion" :css="!nativePageTransitions"
        ><RecommendationsPage
          class="page-screen"
          v-if="page === 'recommendations'"
          ref="recommendationsPage"
          :key="`recommendations-${auth.user.id}`"
          @people="openSocialPage('people')"
          @person="openPerson"
          @catalog="openCatalog"
      /></Transition>
      <Transition name="page-motion" :css="!nativePageTransitions"
        ><ProfilePage
          class="page-screen"
          v-if="showProfile"
          ref="profilePage"
          :key="`profile-${auth.user.id}`"
          :initial-tab="profileTab"
          @back="openCatalog"
          @logout="logout"
          @onboarding="startOnboarding"
      /></Transition>
    </div>
    <AuthPage v-else />
  </AppLayout>
  <EntryLinkDialog
    v-if="
      auth.user &&
      preferences.ready &&
      linkedEntryOpen &&
      linkedEntryId &&
      !resetToken &&
      !onboardingVisible
    "
    :key="linkedEntryId"
    :entry-id="linkedEntryId"
    :open-owned="openOwnedLink"
    @close="closeEntryLink"
    @owned="linkedEntryOpen = false"
  />
  <AppInstall :enabled="auth.ready && !resetToken && !onboardingVisible" />
  <LegalRenewalModal
    v-if="auth.user && legalRenewal && !resetToken"
    :summary="legalSummary"
    :leaving="auth.loading"
    @accepted="legalRenewal = false"
    @logout="leaveFromLegal"
    @close="legalRenewal = false"
  />
  <ConfirmationModal
    v-if="logoutConfirmation"
    title="Выйти из аккаунта?"
    message="Чтобы вернуться к коллекции, нужно будет войти снова."
    confirm-label="Выйти"
    cancel-label="Остаться"
    :loading="auth.loading"
    loading-label="Выходим…"
    @confirm="confirmLogout"
    @close="logoutConfirmation = false"
  />
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { ErrorPage } from '@/pages/error'
import PeoplePage from '@/pages/people/PeoplePage.vue'
import RecommendationsPage from '@/pages/recommendations/RecommendationsPage.vue'
import { useSocialStore } from '@/stores/social'
import AppLayout from './layout/AppLayout.vue'
import ConfirmationModal from '@/shared/ui/modals/ConfirmationModal.vue'
import { dismissModal } from '@/shared/lib/modal'
import { CatalogPage } from '@/pages/catalog'
import ProfilePage from '@/pages/profile/ProfilePage.vue'
import AuthPage from '@/pages/auth/AuthPage.vue'
import OnboardingPage from '@/pages/onboarding/OnboardingPage.vue'
import { useAuthStore } from '@/stores/auth'
import VinylLoader from '@/shared/ui/feedback/VinylLoader.vue'
import BaseButton from '@/shared/ui/buttons/BaseButton.vue'
import type { EntryStatus } from '@/entities/entry'
import { usePreferencesStore } from '@/stores/preferences'
import { transitionView } from '@/shared/lib/view-transition'
import { AppInstall } from '@/features/app-install'
import { EntryLinkDialog } from '@/features/entry-sharing'
import { LegalRenewalModal } from '@/features/legal-consent'
import { loadLegalAcceptance } from '@/api/legal'
import { clearEntryLink } from '@/shared/lib/entry-link'
import { parseRoute, routePath, type AppRoute } from '@/shared/lib/app-route'

const linkedEntryId = ref(
  new URL(window.location.href).searchParams.get('entry') ?? '',
)
const linkedEntryOpen = ref(true)
function closeEntryLink() {
  linkedEntryOpen.value = false
  linkedEntryId.value = ''
  clearEntryLink()
}
async function openOwnedLink(id: string) {
  await openCatalog()
  await nextTick()
  await catalogPage.value?.openLinkedEntry(id)
}

const auth = useAuthStore()
const preferences = usePreferencesStore()
const onboardingVisible = ref(false)
const replayingOnboarding = ref(false)
const finishingOnboarding = ref(false)
const onboardingError = ref('')
watch(() => preferences.ready, ready => {
  if (ready && auth.user) onboardingVisible.value = preferences.settings.onboardingCompleted === false
})
async function startOnboarding() {
  if (!(await canLeaveCurrentPage())) return
  replayingOnboarding.value = true
  onboardingError.value = ''
  await transitionView(() => { onboardingVisible.value = true })
}
async function finishOnboarding(status?: EntryStatus) {
  if (finishingOnboarding.value) return
  finishingOnboarding.value = true
  onboardingError.value = ''
  try {
    await preferences.finishOnboarding()
    await transitionView(() => {
      onboardingVisible.value = false
      replayingOnboarding.value = false
      page.value = 'catalog'
      if (status) { activeSection.value = status; closeEntryLink() }
    }, '.page-stage')

  } catch {
    onboardingError.value = 'Не удалось открыть коллекцию. Попробуй ещё раз — твои настройки сохранены.'
  } finally { finishingOnboarding.value = false }
}
const profileTab = ref<'profile' | 'security' | 'categories' | 'privacy' | 'notifications'>(
  'profile',
)
const resetToken = ref('')
const logoutConfirmation = ref(false)
const page = ref<'catalog' | 'people' | 'recommendations' | 'profile'>(
  'catalog',
)
const showProfile = computed({
  get: () => page.value === 'profile',
  set: (value) => {
    page.value = value ? 'profile' : 'catalog'
  },
})
const social = useSocialStore()
const nativePageTransitions = typeof document.startViewTransition === 'function'
async function changePage(destination: typeof page.value) {
  if (page.value === destination) return
  await transitionView(() => {
    page.value = destination
  })
}
const pageScroll = new Map<string, number>()
watch(
  page,
  async (destination, previous) => {
    pageScroll.set(previous, window.scrollY)
    await nextTick()
    window.scrollTo({
      top: pageScroll.get(destination) ?? 0,
      behavior: 'instant',
    })
    if (destination === 'catalog') catalogPage.value?.syncControls()
  },
  { flush: 'pre' },
)
const catalogPage = ref<InstanceType<typeof CatalogPage>>()
const peoplePage = ref<InstanceType<typeof PeoplePage>>()
const recommendationsPage = ref<InstanceType<typeof RecommendationsPage>>()
const activeSection = ref<EntryStatus>('done')
const profilePage = ref<InstanceType<typeof ProfilePage>>()
const resetPage = ref<InstanceType<typeof AuthPage>>()
const personId = ref('')
// Текущий раздел отражается в адресе: «Назад» в браузере и на Android ведёт к прошлому разделу.
const currentRoute = computed<AppRoute>(() =>
  page.value === 'catalog'
    ? { page: 'catalog', section: activeSection.value }
    : page.value === 'people'
      ? { page: 'people', personId: personId.value }
      : { page: page.value },
)
watch(
  () => routePath(currentRoute.value),
  (path) => {
    if (!auth.user || onboardingVisible.value || resetToken.value) return
    if (window.location.pathname !== path)
      window.history.pushState(null, '', path + window.location.search + window.location.hash)
  },
)
function routeState(route: AppRoute | null) {
  const target = route ?? { page: 'catalog' as const, section: 'done' as const }
  if (target.page === 'catalog') activeSection.value = target.section
  personId.value = target.page === 'people' ? target.personId : ''
  return target.page
}
async function onPopState() {
  if (!auth.user || onboardingVisible.value || resetToken.value) return
  const route = parseRoute(window.location.pathname)
  if (!route || routePath(route) === routePath(currentRoute.value)) return
  if (!(await canLeaveCurrentPage())) {
    window.history.pushState(null, '', routePath(currentRoute.value) + window.location.search)
    return
  }
  const destination = routeState(route)
  await changePage(destination)
}
async function canLeaveCurrentPage() {
  if (resetPage.value && !(await resetPage.value.canLeave())) return false
  if (profilePage.value && !(await profilePage.value.canLeave())) return false
  if (catalogPage.value && !(await catalogPage.value.canLeave())) return false
  if (peoplePage.value && !peoplePage.value.canLeave()) return false
  if (recommendationsPage.value && !recommendationsPage.value.canLeave())
    return false
  return true
}
async function receiveResetToken() {
  const url = new URL(window.location.href)
  const token =
    new URLSearchParams(url.hash.slice(1)).get('resetToken') ??
    url.searchParams.get('resetToken')
  if (!token) return
  url.hash = ''
  url.searchParams.delete('resetToken')
  window.history.replaceState(null, '', url.pathname + url.search)
  if (!(await canLeaveCurrentPage())) return
  showProfile.value = false
  resetToken.value = token
}
void receiveResetToken()
// Новая редакция условий или согласия: после входа просим подтвердить её, иначе только выход.
const legalRenewal = ref(false)
function finishReset() {
  resetToken.value = ''
  void auth.restore()
}
watch(
  () => auth.user?.id,
  (id) => {
    linkedEntryId.value =
      new URL(window.location.href).searchParams.get('entry') ?? ''
    linkedEntryOpen.value = true
    // После входа открываем раздел из адреса, например /people после перехода по ссылке.
    page.value = routeState(parseRoute(window.location.pathname))
    onboardingVisible.value = false
    replayingOnboarding.value = false
    onboardingError.value = ''
    preferences.reset()
    social.reset()
    legalRenewal.value = false
    if (id) {
      void preferences.load()
      void social.load()
      void checkLegal(id)
    }
  },
  { immediate: true },
)
async function openProfile(tab: typeof profileTab.value = 'profile') {
  if (showProfile.value) {
    await profilePage.value?.openTab(tab)
    return
  }
  if (!(await canLeaveCurrentPage())) return
  if (resetToken.value) {
    resetToken.value = ''
    await auth.restore()
    if (!auth.user) return
  }
  profileTab.value = tab
  await changePage('profile')
}
async function openCatalog(section?: EntryStatus) {
  if (onboardingVisible.value) { await finishOnboarding(); return }
  if (!(await canLeaveCurrentPage())) return
  if (resetToken.value) {
    resetToken.value = ''
    await auth.restore()
  }
  if (section && page.value === 'catalog' && section !== activeSection.value) {
    await transitionView(() => {
      activeSection.value = section
    })
  } else if (section) activeSection.value = section
  await changePage('catalog')
}
async function openSocialPage(destination: 'people' | 'recommendations') {
  if (!(await canLeaveCurrentPage())) return
  if (resetToken.value) {
    resetToken.value = ''
    await auth.restore()
  }
  if (destination === 'people') personId.value = ''
  if (auth.user) await changePage(destination)
}
async function openPerson(id: string) {
  // Своя отметка — это своя коллекция, а не чужой профиль.
  if (id === auth.user?.id) return openCatalog()
  await openSocialPage('people')
  if (page.value === 'people') personId.value = id
}
const legalSummary = computed(() => preferences.settings.profilesOpen
  ? 'Сейчас Aftertaste работает в демо-режиме: фото, открытые рецензии и планы видят все пользователи, а не только друзья. Рецензии «Только я» и скрытые планы по-прежнему видны только тебе.'
  : 'Мы обновили условия использования и согласие на обработку данных.')
async function checkLegal(id: string) {
  try {
    const { accepted } = await loadLegalAcceptance()
    if (auth.user?.id === id) legalRenewal.value = !accepted
  } catch { /* Сеть подведёт — спросим при следующем входе. */ }
}
async function leaveFromLegal() {
  if (auth.loading) return
  await auth.logout()
  legalRenewal.value = false
}
async function logout() {
  if (!(await canLeaveCurrentPage())) return
  logoutConfirmation.value = true
}
async function confirmLogout() {
  if (auth.loading) return
  await auth.logout()
  await dismissModal(
    document.querySelector<HTMLDialogElement>(
      'dialog:has(.confirmation-message)',
    ),
  )
  logoutConfirmation.value = false
  if (!auth.user) resetToken.value = ''
}
let socialPoll: ReturnType<typeof setInterval> | undefined
function refreshSocial() {
  if (auth.user && document.visibilityState === 'visible') void social.load()
}
// Нажатие на пуш при открытом окне: service worker просит перейти к уведомлениям без перезагрузки.
function onWorkerMessage(event: MessageEvent) {
  if (event.data?.type !== 'aftertaste:navigate' || !auth.user) return
  refreshSocial()
  if (parseRoute(String(event.data.path))?.page === 'recommendations') void openSocialPage('recommendations')
}
onMounted(() => {
  socialPoll = setInterval(refreshSocial, 60000)
  navigator.serviceWorker?.addEventListener('message', onWorkerMessage)
  window.addEventListener('focus', refreshSocial)
  document.addEventListener('visibilitychange', refreshSocial)
  window.addEventListener('aftertaste:session-expired', auth.expire)
  window.addEventListener('hashchange', receiveResetToken)
  window.addEventListener('popstate', onPopState)
  void auth.restore()
})
onUnmounted(() => {
  clearInterval(socialPoll)
  navigator.serviceWorker?.removeEventListener('message', onWorkerMessage)
  window.removeEventListener('focus', refreshSocial)
  document.removeEventListener('visibilitychange', refreshSocial)
  window.removeEventListener('aftertaste:session-expired', auth.expire)
  window.removeEventListener('hashchange', receiveResetToken)
  window.removeEventListener('popstate', onPopState)
})
</script>

<style scoped lang="scss" src="@/styles/app.scss"></style>
