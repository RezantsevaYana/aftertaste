<template>
  <div class="admin-app">
    <header class="admin-header">
      <a class="admin-brand" href="/admin"
        ><img
          src="/brand/vinyl-mark-drawn-v2.svg"
          width="28"
          height="28"
          alt=""
        />aftertaste<span>Управление</span></a
      >
      <div>
        <a href="/"><BaseIcon icon="lucide:arrow-left" />Моя коллекция</a
        ><BaseButton
          v-if="user"
          variant="text"
          :loading="logoutLoading"
          @click="logout"
          >Выйти</BaseButton
        >
      </div>
    </header>
    <main v-if="mode !== 'panel'" class="admin-access">
      <div
        v-if="mode === 'checking'"
        class="admin-access-message"
        role="status"
      >
        <VinylLoader />
        <p>Проверяем доступ…</p>
      </div>
      <template v-else-if="mode === 'login'"
        ><h1>Вход в управление</h1>
        <p>Используй аккаунт с правами администратора.</p>
        <form class="admin-login-form" novalidate @submit.prevent="login">
          <BaseInput
            id="admin-email"
            v-model="credentials.email"
            label="Email"
            type="email"
            autocomplete="username"
            :error="loginErrors.email"
            :disabled="loginLoading"
          /><BaseInput
            id="admin-password"
            v-model="credentials.password"
            label="Пароль"
            type="password"
            autocomplete="current-password"
            :error="loginErrors.password"
            :disabled="loginLoading"
          />
          <p v-if="error" class="admin-access-error" role="alert">
            {{ error }}
          </p>
          <BaseButton
            type="submit"
            :loading="loginLoading"
            loading-label="Входим…"
            >Войти</BaseButton
          >
        </form></template
      >
      <template v-else-if="mode === 'forbidden'"
        ><BaseIcon class="admin-access-icon" icon="lucide:lock-keyhole" />
        <h1>Нет доступа</h1>
        <p>Этому аккаунту не выданы права администратора.</p>
        <BaseButton :loading="logoutLoading" @click="logout"
          >Войти другим аккаунтом</BaseButton
        >
        <p v-if="error" role="alert" class="admin-access-error">
          {{ error }}
        </p></template
      >
      <template v-else
        ><h1>Не удалось открыть управление</h1>
        <p role="alert">{{ error }}</p>
        <BaseButton @click="restore">Попробовать снова</BaseButton></template
      >
    </main>
    <div v-else class="admin-workspace">
      <aside class="admin-sidebar">
        <p>{{ user?.firstName || user?.handle }}</p>
        <small>{{ user?.email }}</small>
        <nav aria-label="Разделы управления">
          <a
            v-for="item in sections"
            :key="item.value"
            :href="item.href"
            :aria-current="section === item.value ? 'page' : undefined"
            @click.prevent="navigate(item.value)"
            ><BaseIcon :icon="item.icon" />{{ item.label
            }}<span v-if="item.count !== undefined">{{ item.count }}</span></a
          >
        </nav>
      </aside>
      <main class="admin-main">
        <p v-if="error" class="admin-access-error" role="alert">{{ error }}</p>
        <AdminUsers
          v-if="section === 'users'"
          @changed="loadOverview"
        /><AdminEntries
          v-else-if="section === 'entries'"
          :categories="categories"
        /><AdminCategories
          v-else-if="section === 'categories'"
          @changed="loadOverview"
        /><AdminFeedback
          v-else-if="section === 'feedback'"
          @changed="loadOverview"
        /><AdminAudit
          v-else
        />
      </main>
    </div>
  </div>
</template>
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import useVuelidate from '@vuelidate/core'
import { email, helpers, required } from '@vuelidate/validators'
import { ApiError } from '@/api/http'
import { signIn, signOut, type User } from '@/api/auth'
import {
  adminMe,
  adminSummary,
  adminCategories,
  type AdminCategory,
  type AdminSummary,
} from '@/api/admin'
import { BaseButton, BaseIcon, BaseInput, VinylLoader } from '@/shared/ui'
import AdminUsers from '@/pages/admin/components/AdminUsers.vue'
import AdminEntries from '@/pages/admin/components/AdminEntries.vue'
import AdminCategories from '@/pages/admin/components/AdminCategories.vue'
import AdminFeedback from '@/pages/admin/components/AdminFeedback.vue'
import AdminAudit from '@/pages/admin/components/AdminAudit.vue'
type Section = 'users' | 'entries' | 'categories' | 'feedback' | 'audit'
const mode = ref<'checking' | 'login' | 'forbidden' | 'error' | 'panel'>(
  'checking',
)
const user = ref<User>(),
  summary = ref<AdminSummary>(),
  categories = ref<AdminCategory[]>([]),
  section = ref<Section>('users')
const error = ref(''),
  loginLoading = ref(false),
  logoutLoading = ref(false),
  submitted = ref(false)
const credentials = reactive({ email: '', password: '' })
const validation = useVuelidate(
  {
    email: {
      required: helpers.withMessage('Укажи email.', required),
      email: helpers.withMessage('Проверь email.', email),
    },
    password: { required: helpers.withMessage('Укажи пароль.', required) },
  },
  credentials,
)
const loginErrors = computed(() => ({
  email: submitted.value
    ? String(validation.value.email.$errors[0]?.$message ?? '')
    : undefined,
  password: submitted.value
    ? String(validation.value.password.$errors[0]?.$message ?? '')
    : undefined,
}))
const sections = computed(() => [
  {
    value: 'users' as const,
    label: 'Пользователи',
    icon: 'lucide:users-round',
    href: '/admin/users',
    count: summary.value?.users,
  },
  {
    value: 'entries' as const,
    label: 'Все записи',
    icon: 'lucide:library',
    href: '/admin/entries',
    count: summary.value?.entries,
  },
  {
    value: 'categories' as const,
    label: 'Категории',
    icon: 'lucide:tags',
    href: '/admin/categories',
    count: undefined,
  },
  {
    value: 'feedback' as const,
    label: 'Обратная связь',
    icon: 'lucide:message-square',
    href: '/admin/feedback',
    count: summary.value?.feedback,
  },
  {
    value: 'audit' as const,
    label: 'Журнал',
    icon: 'lucide:history',
    href: '/admin/audit',
    count: undefined,
  },
])
function readSection() {
  const value = location.pathname.split('/')[2]
  section.value = sections.value.some((item) => item.value === value)
    ? (value as Section)
    : 'users'
}
function navigate(value: Section) {
  if (value === section.value) return
  section.value = value
  history.pushState(null, '', `/admin/${value}`)
  window.scrollTo({ top: 0, behavior: 'instant' })
}
async function loadOverview() {
  try {
    const [stats, defs] = await Promise.all([
      adminSummary(),
      adminCategories({}),
    ])
    summary.value = stats
    categories.value = defs.defaults
  } catch (cause) {
    if (!(cause instanceof ApiError && [401, 403].includes(cause.status)))
      error.value = 'Не удалось обновить сводку. Перезагрузи страницу.'
  }
}
async function restore() {
  mode.value = 'checking'
  error.value = ''
  try {
    user.value = await adminMe()
    mode.value = 'panel'
    await loadOverview()
  } catch (cause) {
    user.value = undefined
    mode.value =
      cause instanceof ApiError && cause.status === 401
        ? 'login'
        : cause instanceof ApiError && cause.status === 403
          ? 'forbidden'
          : 'error'
    if (mode.value === 'error')
      error.value = 'Проверь подключение и попробуй снова.'
  }
}
async function login() {
  if (loginLoading.value) return
  submitted.value = true
  if (!(await validation.value.$validate())) return
  loginLoading.value = true
  error.value = ''
  try {
    await signIn(credentials.email, credentials.password)
    credentials.password = ''
    await restore()
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Не удалось войти'
  } finally {
    loginLoading.value = false
  }
}
async function logout() {
  if (logoutLoading.value) return
  logoutLoading.value = true
  error.value = ''
  try {
    await signOut()
    user.value = undefined
    mode.value = 'login'
    credentials.password = ''
    submitted.value = false
    validation.value.$reset()
  } catch {
    error.value = 'Не удалось выйти. Попробуй снова.'
  } finally {
    logoutLoading.value = false
  }
}
function onAccess(event: Event) {
  const status = (event as CustomEvent<number>).detail
  user.value = undefined
  mode.value = status === 403 ? 'forbidden' : 'login'
}
onMounted(() => {
  readSection()
  document.title = 'Управление · Aftertaste'
  window.addEventListener('popstate', readSection)
  window.addEventListener('aftertaste:admin-access', onAccess)
  void restore()
})
onBeforeUnmount(() => {
  document.title = 'Aftertaste'
  window.removeEventListener('popstate', readSection)
  window.removeEventListener('aftertaste:admin-access', onAccess)
})
</script>
<style scoped lang="scss" src="@/styles/admin/admin-page.scss"></style>
