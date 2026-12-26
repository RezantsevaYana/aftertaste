<template>
  <section class="profile-page" aria-labelledby="profile-title">
    <aside class="profile-sidebar">
      <div class="profile-identity">
        <UserAvatar :avatar="auth.user?.avatar" :first-name="auth.user?.firstName" :last-name="auth.user?.lastName" size="medium" />
        <div><strong>{{ auth.user?.firstName || 'Твой аккаунт' }}</strong><small>Твой аккаунт</small></div>
      </div>
      <nav class="profile-navigation" aria-label="Разделы кабинета">
        <button v-for="item in tabs" :key="item.id" type="button" :aria-current="tab === item.id ? 'page' : undefined" @click="selectTab(item.id)">
          <BaseIcon :icon="item.icon" />{{ item.label }}
        </button>
      </nav>
      <div class="profile-collection-action"><CollectionReturnButton @click="emit('back')" /></div>
      <button class="profile-logout" type="button" :disabled="auth.loading" @click="emit('logout')"><BaseIcon icon="lucide:log-out" />Выйти из аккаунта</button>
    </aside>
    <div class="profile-main">
      <div class="profile-page-heading">
        <h1 id="profile-title" ref="heading" tabindex="-1">Личный кабинет</h1>
        <p>Профиль, пароль, категории, приватность и уведомления.</p>
      </div>
      <div class="profile-mobile-collection-action"><CollectionReturnButton @click="emit('back')" /></div>
      <nav v-sliding-tabs class="profile-tabs" aria-label="Разделы кабинета">
        <button v-for="item in tabs" :key="item.id" type="button" :aria-current="tab === item.id ? 'page' : undefined" @click="selectTab(item.id)">{{ item.mobileLabel }}</button>
      </nav>
      <div class="profile-panel">
        <ProfileForm v-if="tab === 'profile'" ref="profileForm" />
        <template v-else-if="tab === 'security'"><PasswordChangeForm ref="passwordForm" /><DeleteAccountForm /></template>
        <CategoriesSettings v-else-if="tab === 'categories'" ref="categoriesForm" />
        <NotificationSettings v-else-if="tab === 'notifications'" ref="notificationsForm" />
        <PrivacySettings v-else ref="privacyForm" />
      </div>
      <div v-if="tab === 'profile'" class="profile-onboarding"><BaseButton variant="text" size="compact" @click="emit('onboarding')"><BaseIcon icon="lucide:circle-help" />Знакомство с Aftertaste</BaseButton></div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { vSlidingTabs } from '@/shared/directives/sliding-tabs'
import { nextTick, ref } from 'vue'
import { useAuthStore } from '@/stores/auth'
import UserAvatar from '@/shared/ui/avatar/UserAvatar.vue'
import BaseIcon from '@/shared/ui/icons/BaseIcon.vue'
import BaseButton from '@/shared/ui/buttons/BaseButton.vue'
import CollectionReturnButton from '@/shared/ui/navigation/CollectionReturnButton.vue'
import ProfileForm from '@/pages/profile/components/ProfileForm.vue'
import PasswordChangeForm from '@/pages/profile/components/PasswordChangeForm.vue'
import DeleteAccountForm from '@/pages/profile/components/DeleteAccountForm.vue'
import CategoriesSettings from '@/pages/profile/components/CategoriesSettings.vue'
import PrivacySettings from '@/pages/profile/components/PrivacySettings.vue'
import NotificationSettings from '@/pages/profile/components/NotificationSettings.vue'
import { transitionView } from '@/shared/lib/view-transition'

const emit = defineEmits<{
  back: []
  logout: []
  onboarding: []
}>()
const props = withDefaults(defineProps<{
  initialTab?: 'profile' | 'security' | 'categories' | 'privacy' | 'notifications'
}>(), { initialTab: 'profile' })
const auth = useAuthStore()
const tabs = [
  { id: 'profile', label: 'Профиль', mobileLabel: 'Профиль', icon: 'lucide:user-round' },
  { id: 'security', label: 'Безопасность', mobileLabel: 'Аккаунт', icon: 'lucide:lock-keyhole' },
  { id: 'categories', label: 'Мои категории', mobileLabel: 'Категории', icon: 'lucide:grid-2x2' },
  { id: 'privacy', label: 'Приватность', mobileLabel: 'Приватность', icon: 'lucide:shield' },
  { id: 'notifications', label: 'Уведомления', mobileLabel: 'Уведомления', icon: 'lucide:bell' },
] as const
const tab = ref(props.initialTab)
const profileForm = ref<InstanceType<typeof ProfileForm>>()
const passwordForm = ref<InstanceType<typeof PasswordChangeForm>>()
const categoriesForm = ref<InstanceType<typeof CategoriesSettings>>()
const privacyForm = ref<InstanceType<typeof PrivacySettings>>()
const notificationsForm = ref<InstanceType<typeof NotificationSettings>>()
const heading = ref<HTMLHeadingElement>()

async function canLeave() {
  const activeForm = { profile: profileForm.value, security: passwordForm.value, categories: categoriesForm.value, privacy: privacyForm.value, notifications: notificationsForm.value }[tab.value]
  return activeForm ? activeForm.canLeave() : true
}

async function selectTab(value: typeof tab.value) {
  if (value === tab.value || !await canLeave()) return
  await transitionView(async () => {
    tab.value = value
    await nextTick()
    if (heading.value && heading.value.getBoundingClientRect().top < 0) {
      heading.value.scrollIntoView({ block: 'start', behavior: 'instant' })
    }
    heading.value?.focus({ preventScroll: true })
  })
}

defineExpose({ canLeave, openTab: selectTab })
</script>

<style scoped lang="scss" src="@/styles/auth/profile-page.scss"></style>
