<template>
  <section class="admin-section" aria-labelledby="admin-users-title">
    <div class="admin-section-heading">
      <h1 id="admin-users-title">Пользователи</h1>
      <p>Аккаунты, доступ и количество записей.</p>
    </div>
    <div class="admin-filters">
      <BaseInput
        id="admin-user-search"
        v-model="q"
        label="Email, ник или имя"
        type="search"
      /><BaseSelect
        id="admin-user-state"
        v-model="state"
        label="Статус"
        :options="stateOptions"
      />
    </div>
    <p v-if="error" class="admin-error" role="alert">
      {{ error }}
      <BaseButton variant="text" @click="refresh">Повторить</BaseButton>
    </p>
    <p v-if="loading" class="admin-loading" role="status">
      Загружаем пользователей…
    </p>
    <div
      class="admin-table-wrap"
      tabindex="0"
      aria-label="Таблица пользователей"
      :aria-busy="loading"
    >
      <table class="admin-table" role="table">
        <thead role="rowgroup">
          <tr role="row">
            <th scope="col" role="columnheader">Пользователь</th>
            <th scope="col" role="columnheader">Email</th>
            <th scope="col" role="columnheader">Регистрация</th>
            <th scope="col" role="columnheader">Записей</th>
            <th scope="col" role="columnheader">Статус</th>
            <th scope="col" role="columnheader">Действие</th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          <tr role="row" v-for="item in rows" :key="item.id">
            <td role="cell" data-label="Пользователь">
              <strong>{{ item.label }}</strong
              ><small>@{{ item.handle }}</small>
            </td>
            <td role="cell" data-label="Email" data-wide>{{ item.email }}</td>
            <td role="cell" data-label="Регистрация">{{ item.dateLabel }}</td>
            <td role="cell" data-label="Записей">{{ item._count.entries }}</td>
            <td role="cell" data-label="Статус">
              <span
                class="admin-status"
                :class="{ 'admin-status--blocked': item.blockedAt }"
                >{{ item.statusLabel }}</span
              >
            </td>
            <td role="cell" data-label="Действие" data-actions>
              <div v-if="item.role !== 'admin'" class="admin-user-actions">
                <BaseButton
                  variant="text"
                  size="compact"
                  :disabled="loading || !!target || !!deleting"
                  @click="openStatus(item)"
                  >{{
                    item.blockedAt ? 'Восстановить доступ' : 'Заблокировать'
                  }}</BaseButton
                >
                <IconButton
                  icon="lucide:trash-2"
                  :label="`Удалить аккаунт @${item.handle}`"
                  size="compact"
                  tone="danger"
                  :tooltip="true"
                  :disabled="loading || !!target || !!deleting"
                  @click="deleting = item"
                />
              </div>
              <span v-else class="admin-muted">Защищённый аккаунт</span>
            </td>
          </tr>
          <tr role="row" v-if="!loading && !rows.length">
            <td colspan="6" class="admin-empty">Пользователи не найдены</td>
          </tr>
        </tbody>
      </table>
    </div>
    <AdminPagination
      v-if="data"
      :page="page"
      :total="data.total"
      :page-size="data.pageSize"
      :loading="loading"
      @page="page = $event"
    />
    <ConfirmationModal
      v-if="target"
      :title="
        target.blockedAt
          ? 'Восстановить доступ?'
          : 'Заблокировать пользователя?'
      "
      :message="confirmationMessage"
      :confirm-label="target.blockedAt ? 'Восстановить' : 'Заблокировать'"
      :loading="saving"
      loading-label="Сохраняем…"
      @close="target = undefined"
      @confirm="confirmStatus"
    />
    <AdminDeleteUserModal
      v-if="deleting"
      :user="deleting"
      @close="deleting = undefined"
      @deleted="userDeleted"
    />
    <BaseToast v-if="toast" :message="toast" @close="toast = ''" />
  </section>
</template>
<script setup lang="ts">
import { computed, ref } from 'vue'
import { adminUsers, setUserBlocked, type AdminUser } from '@/api/admin'
import {
  BaseButton,
  IconButton,
  BaseInput,
  BaseSelect,
  BaseToast,
  ConfirmationModal,
} from '@/shared/ui'
import { dismissModal } from '@/shared/lib/modal'
import { useAdminList } from '@/pages/admin/composables/useAdminList'
import AdminDeleteUserModal from '@/pages/admin/components/AdminDeleteUserModal.vue'
import AdminPagination from '@/pages/admin/components/AdminPagination.vue'
const emit = defineEmits<{
  changed: []
}>()
const q = ref<string | number>(''),
  state = ref('')
const filters = computed(() => ({ q: String(q.value), state: state.value }))
const { data, page, loading, error, refresh } = useAdminList(
  adminUsers,
  filters,
)
const rows = computed(
  () =>
    data.value?.items.map((item) => ({
      ...item,
      label:
        [item.firstName, item.lastName].filter(Boolean).join(' ') ||
        item.handle,
      dateLabel: new Date(item.createdAt).toLocaleDateString('ru-RU'),
      statusLabel:
        item.role === 'admin'
          ? 'Администратор'
          : item.blockedAt
            ? 'Заблокирован'
            : 'Активен',
    })) ?? [],
)
const stateOptions = [
  { value: '', label: 'Все статусы' },
  { value: 'active', label: 'Активные' },
  { value: 'blocked', label: 'Заблокированные' },
  { value: 'admin', label: 'Администраторы' },
]
const target = ref<AdminUser>()
const deleting = ref<AdminUser>()
const saving = ref(false),
  mutationError = ref(''),
  toast = ref('')
const confirmationMessage = computed(
  () =>
    mutationError.value ||
    (target.value?.blockedAt
      ? `«${target.value.handle}» снова сможет войти в аккаунт. Старые сессии останутся закрытыми.`
      : `«${target.value?.handle}» потеряет доступ, все сессии будут закрыты. Записи пользователя сохранятся.`),
)
async function userDeleted() {
  toast.value = 'Аккаунт и его данные удалены'
  if (rows.value.length === 1 && page.value > 1) page.value--
  else await refresh()
  emit('changed')
}
function openStatus(user: AdminUser) {
  mutationError.value = ''
  target.value = user
}
async function confirmStatus() {
  if (!target.value || saving.value) return
  saving.value = true
  try {
    const wasBlocked = !!target.value.blockedAt
    await setUserBlocked(target.value)
    await dismissModal(
      document.querySelector('dialog:has(.confirmation-message)'),
    )
    target.value = undefined
    toast.value = wasBlocked
      ? 'Доступ восстановлен'
      : 'Пользователь заблокирован'
    await refresh()
    emit('changed')
  } catch (cause) {
    mutationError.value =
      cause instanceof Error ? cause.message : 'Не удалось изменить доступ'
  } finally {
    saving.value = false
  }
}
</script>
<style scoped lang="scss" src="@/styles/admin/admin-section.scss"></style>
