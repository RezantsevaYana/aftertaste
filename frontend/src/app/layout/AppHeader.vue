<template>
  <div class="site-header-shell" :class="{ 'site-header-shell--sticky': auth.user && !onboarding }">
  <header class="site-header" :class="{ 'site-header--compact': compact }">
    <div class="header-content">
      <a class="brand" href="./" aria-label="Aftertaste — моя коллекция" @click.prevent="emit('catalog', 'done')">
        <img class="brand-record" src="/brand/vinyl-mark-drawn-v2.svg" alt="" width="34" height="34" />
        <span class="brand-name">aftertaste</span>
      </a>
      <template v-if="auth.user && !onboarding">
        <nav v-sliding-tabs class="header-navigation" aria-label="Основные разделы">
          <button type="button" :aria-current="activePage === 'catalog' ? 'page' : undefined" @click="emit('catalog')">Моя коллекция</button>
          <button type="button" :aria-current="activePage === 'people' ? 'page' : undefined" @click="emit('navigate', 'people')">Люди</button>
          <button type="button" :aria-current="activePage === 'recommendations' ? 'page' : undefined" @click="emit('navigate', 'recommendations')">Уведомления<span v-if="social.count" class="header-counter">{{ social.count }}</span></button>
        </nav>
        <div class="header-account">
          <button type="button" class="account-avatar" :aria-current="activePage === 'profile' ? 'page' : undefined" aria-label="Личный кабинет" @click="emit('profile')">
            <UserAvatar :avatar="auth.user.avatar" :first-name="auth.user.firstName" :last-name="auth.user.lastName" />
          </button>
          <BaseDropdown :label="accountMenuLabel" :disabled="auth.loading">
            <template #trigger>
              <span class="account-chevron" aria-hidden="true"><BaseIcon icon="lucide:chevron-down" /></span>
            </template>
            <template #default="{ close }">
              <div class="account-menu">
                <div class="account-identity">
                  <button type="button" @click="openProfile(close)">
                    <strong>{{ accountLabel }}</strong>
                    <small>{{ auth.user.email }}</small>
                  </button>
                </div>
                <nav aria-label="Аккаунт">
                  <button type="button" @click="openCollection(close)"><BaseIcon icon="lucide:library" />Коллекция</button>
                  <button type="button" @click="close(); emit('navigate', 'people')"><BaseIcon icon="lucide:users-round" />Люди</button>
                  <button type="button" @click="close(); emit('navigate', 'recommendations')"><BaseIcon icon="lucide:bell" />Уведомления</button>
                  <button type="button" @click="openProfile(close)"><BaseIcon icon="lucide:user-round" />Личный кабинет</button>
                  <a v-if="auth.user.role === 'admin'" href="/admin" @click="close()"><BaseIcon icon="lucide:shield" />Админка</a>
                  <button v-if="pwa.available" type="button" @click="close(); pwa.openGuide()"><BaseIcon icon="lucide:download" />Установить приложение</button>
                  <button type="button" class="account-logout" :disabled="auth.loading" @click="signOut(close)"><BaseIcon icon="lucide:log-out" />Выйти</button>
                </nav>
              </div>
            </template>
          </BaseDropdown>
          <span v-if="auth.error" class="account-error" role="alert">{{ auth.error }}</span>
        </div>
      </template>
      <span v-else class="header-note">Личный культурный дневник</span>
    </div>
  </header>
  </div>
</template>

<script setup lang="ts">
import { usePwaStore } from '@/stores/pwa'
import { vSlidingTabs } from '@/shared/directives/sliding-tabs'
import { useSocialStore } from '@/stores/social'
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import type { EntryStatus } from '@/entities/entry'
import BaseIcon from '@/shared/ui/icons/BaseIcon.vue'
import BaseDropdown from '@/shared/ui/navigation/BaseDropdown.vue'
import UserAvatar from '@/shared/ui/avatar/UserAvatar.vue'
import { useAuthStore } from '@/stores/auth'

defineProps<{
  onboarding?: boolean
  activePage?: 'catalog' | 'people' | 'recommendations' | 'profile'
  activeSection?: EntryStatus
}>()
const emit = defineEmits<{
  navigate: [page: 'people' | 'recommendations']
  profile: []
  catalog: [section?: EntryStatus]
  logout: []
  compact: [value: boolean]
}>()
const pwa = usePwaStore()
const social = useSocialStore()
const auth = useAuthStore()
const compact = ref(false)
let scrollFrame = 0
function updateCompact() {
  if (!auth.user) { compact.value = false; return }
  // Different entry/exit thresholds prevent toggling around a single scroll position.
  if (!compact.value && window.scrollY > 80) compact.value = true
  else if (compact.value && window.scrollY < 32) compact.value = false
}
function onScroll() {
  cancelAnimationFrame(scrollFrame)
  scrollFrame = requestAnimationFrame(updateCompact)
}
watch(compact, value => emit('compact', value), { flush: 'sync' })
watch(() => auth.user, updateCompact)
onMounted(() => {
  window.addEventListener('scroll', onScroll, { passive: true })
  updateCompact()
})
onBeforeUnmount(() => {
  cancelAnimationFrame(scrollFrame)
  window.removeEventListener('scroll', onScroll)
})
const firstName = computed(() => auth.user?.firstName || 'Аккаунт')
const accountLabel = computed(() => [auth.user?.firstName, auth.user?.lastName].filter(Boolean).join(' ') || 'Твой аккаунт')
const accountMenuLabel = computed(() => `${firstName.value} — меню аккаунта`)

function openCollection(close: () => void) {
  close()
  emit('catalog', 'done')
}
function openProfile(close: () => void) {
  close()
  emit('profile')
}
function signOut(close: () => void) {
  close()
  emit('logout')
}
</script>

<style scoped lang="scss" src="@/styles/layout/app-header.scss"></style>
