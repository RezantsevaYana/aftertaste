<template>
  <section class="admin-section" aria-labelledby="admin-feedback-title">
    <div class="admin-section-heading">
      <h1 id="admin-feedback-title">Обратная связь</h1>
      <p>
        Баги и идеи из формы в подвале сайта. Новые сверху. Когда правка
        сделана, отметь сообщение — оно уйдёт из счётчика.
      </p>
    </div>
    <div class="admin-filters">
      <BaseSelect
        id="admin-feedback-kind"
        v-model="kind"
        label="Тип"
        :options="kindOptions"
      />
      <BaseSelect
        id="admin-feedback-status"
        v-model="status"
        label="Статус"
        :options="statusOptions"
      />
    </div>
    <p v-if="error" class="admin-error" role="alert">
      {{ error }}
      <BaseButton variant="text" @click="refresh">Повторить</BaseButton>
    </p>
    <p v-if="loading" class="admin-loading" role="status">
      Загружаем сообщения…
    </p>
    <div
      class="admin-table-wrap"
      tabindex="0"
      aria-label="Таблица сообщений"
      :aria-busy="loading"
    >
      <table class="admin-table" role="table">
        <thead role="rowgroup">
          <tr role="row">
            <th scope="col" role="columnheader">Сообщение</th>
            <th scope="col" role="columnheader">Тип</th>
            <th scope="col" role="columnheader">Скриншоты</th>
            <th scope="col" role="columnheader">От кого</th>
            <th scope="col" role="columnheader">Когда</th>
            <th scope="col" role="columnheader">Статус</th>
            <th scope="col" role="columnheader">Действие</th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          <tr
            role="row"
            v-for="item in rows"
            :key="item.id"
            :class="{ 'admin-row--resolved': item.resolvedAt }"
          >
            <td role="cell" data-label="Сообщение">
              <button
                class="admin-entry-link"
                type="button"
                @click="selectedId = item.id"
              >
                {{ item.preview }}
              </button>
            </td>
            <td role="cell" data-label="Тип">
              <span
                class="admin-status"
                :class="{ 'admin-status--blocked': item.kind === 'bug' }"
                >{{ item.kind === 'bug' ? 'Баг' : 'Идея' }}</span
              >
            </td>
            <td role="cell" data-label="Скриншоты">
              {{ item.photoCount || '—' }}
            </td>
            <td role="cell" data-label="От кого" data-wide>
              @{{ item.user.handle }}<small>{{ item.user.email }}</small>
            </td>
            <td role="cell" data-label="Когда">{{ item.dateLabel }}</td>
            <td role="cell" data-label="Статус">
              <span
                class="admin-status"
                :class="{ 'admin-status--done': item.resolvedAt }"
                :title="item.resolvedLabel"
                >{{ item.resolvedAt ? '✓ Сделано' : 'Новое' }}</span
              >
            </td>
            <td role="cell" data-label="Действие" data-actions>
              <div class="admin-user-actions">
                <BaseButton
                  variant="text"
                  size="compact"
                  :loading="resolvingId === item.id"
                  loading-label="Сохраняем…"
                  :disabled="busy"
                  @click="toggleResolved(item)"
                  >{{
                    item.resolvedAt ? 'Вернуть в работу' : 'Отметить сделанным'
                  }}</BaseButton
                >
                <IconButton
                  icon="lucide:trash-2"
                  label="Удалить сообщение"
                  size="compact"
                  tone="danger"
                  :tooltip="true"
                  :disabled="busy"
                  @click="askDelete(item)"
                />
              </div>
            </td>
          </tr>
          <tr role="row" v-if="!loading && !rows.length">
            <td colspan="7" class="admin-empty">
              {{ status || kind ? 'Таких сообщений нет' : 'Сообщений пока нет' }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <AdminFeedbackDetails
      v-if="selectedId"
      :feedback-id="selectedId"
      @close="selectedId = undefined"
      @resolved="feedbackResolved"
      @remove="askDelete"
    />
    <ConfirmationModal
      v-if="deleting"
      title="Удалить сообщение?"
      :message="deleteMessage"
      confirm-label="Удалить"
      :loading="removing"
      loading-label="Удаляем…"
      @close="deleting = undefined"
      @confirm="confirmDelete"
    />
    <BaseToast v-if="toast" :message="toast" @close="toast = ''" />
    <AdminPagination
      v-if="data"
      :page="page"
      :total="data.total"
      :page-size="data.pageSize"
      :loading="loading"
      @page="page = $event"
    />
  </section>
</template>
<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  adminFeedback,
  deleteFeedback,
  setFeedbackResolved,
  type AdminFeedback,
} from '@/api/admin'
import {
  BaseButton,
  BaseSelect,
  BaseToast,
  ConfirmationModal,
  IconButton,
} from '@/shared/ui'
import { dismissModal } from '@/shared/lib/modal'
import { useAdminList } from '@/pages/admin/composables/useAdminList'
import AdminFeedbackDetails from '@/pages/admin/components/AdminFeedbackDetails.vue'
import AdminPagination from '@/pages/admin/components/AdminPagination.vue'
const emit = defineEmits<{
  changed: []
}>()
const kind = ref('')
const status = ref('open')
const selectedId = ref<string>()
const statusOptions = [
  { value: 'open', label: 'Новые' },
  { value: 'resolved', label: 'Сделанные' },
  { value: '', label: 'Все' },
]
const kindOptions = [
  { value: '', label: 'Все сообщения' },
  { value: 'bug', label: 'Баги' },
  { value: 'idea', label: 'Идеи' },
]
const { data, page, loading, error, refresh } = useAdminList(
  adminFeedback,
  computed(() => ({ kind: kind.value, status: status.value })),
)
type Target = Pick<AdminFeedback, 'id' | 'kind' | 'resolvedAt'>
const resolvingId = ref('')
const deleting = ref<Target>()
const removing = ref(false)
const deleteError = ref('')
const toast = ref('')
const busy = computed(
  () => loading.value || !!resolvingId.value || removing.value,
)
const deleteMessage = computed(
  () =>
    deleteError.value ||
    `${deleting.value?.kind === 'bug' ? 'Баг' : 'Идея'} вместе со скриншотами удалится насовсем. Вернуть не получится.`,
)
async function toggleResolved(item: Target) {
  if (busy.value) return
  resolvingId.value = item.id
  try {
    await setFeedbackResolved(item.id, !item.resolvedAt)
    toast.value = item.resolvedAt ? 'Сообщение снова в работе' : 'Отмечено: сделано'
    await feedbackResolved()
  } catch (cause) {
    toast.value =
      cause instanceof Error ? cause.message : 'Не удалось сохранить статус'
  } finally {
    resolvingId.value = ''
  }
}
async function feedbackResolved() {
  await refresh()
  emit('changed')
}
function askDelete(item: Target) {
  deleteError.value = ''
  deleting.value = item
}
async function confirmDelete() {
  if (!deleting.value || removing.value) return
  removing.value = true
  try {
    await deleteFeedback(deleting.value.id)
    await dismissModal(
      document.querySelector('dialog:has(.confirmation-message)'),
    )
    deleting.value = undefined
    toast.value = 'Сообщение удалено'
    if (rows.value.length === 1 && page.value > 1) page.value--
    else await refresh()
    emit('changed')
  } catch (cause) {
    deleteError.value =
      cause instanceof Error ? cause.message : 'Не удалось удалить сообщение'
  } finally {
    removing.value = false
  }
}
const rows = computed(
  () =>
    data.value?.items.map((item) => ({
      ...item,
      preview:
        item.text.length > 140 ? `${item.text.slice(0, 140).trimEnd()}…` : item.text,
      dateLabel: new Date(item.createdAt).toLocaleString('ru-RU', {
        dateStyle: 'short',
        timeStyle: 'short',
      }),
      resolvedLabel: item.resolvedAt
        ? `Сделано ${new Date(item.resolvedAt).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' })}`
        : undefined,
    })) ?? [],
)
</script>
<style scoped lang="scss" src="@/styles/admin/admin-section.scss"></style>
