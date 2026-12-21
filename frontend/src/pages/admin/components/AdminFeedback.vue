<template>
  <section class="admin-section" aria-labelledby="admin-feedback-title">
    <div class="admin-section-heading">
      <h1 id="admin-feedback-title">Обратная связь</h1>
      <p>Баги и идеи из формы в подвале сайта. Новые сверху.</p>
    </div>
    <div class="admin-filters">
      <BaseSelect
        id="admin-feedback-kind"
        v-model="kind"
        label="Тип"
        :options="kindOptions"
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
          </tr>
        </thead>
        <tbody role="rowgroup">
          <tr role="row" v-for="item in rows" :key="item.id">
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
          </tr>
          <tr role="row" v-if="!loading && !rows.length">
            <td colspan="5" class="admin-empty">Сообщений пока нет</td>
          </tr>
        </tbody>
      </table>
    </div>
    <AdminFeedbackDetails
      v-if="selectedId"
      :feedback-id="selectedId"
      @close="selectedId = undefined"
    />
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
import { adminFeedback } from '@/api/admin'
import { BaseButton, BaseSelect } from '@/shared/ui'
import { useAdminList } from '@/pages/admin/composables/useAdminList'
import AdminFeedbackDetails from '@/pages/admin/components/AdminFeedbackDetails.vue'
import AdminPagination from '@/pages/admin/components/AdminPagination.vue'
const kind = ref('')
const selectedId = ref<string>()
const kindOptions = [
  { value: '', label: 'Все сообщения' },
  { value: 'bug', label: 'Баги' },
  { value: 'idea', label: 'Идеи' },
]
const { data, page, loading, error, refresh } = useAdminList(
  adminFeedback,
  computed(() => ({ kind: kind.value })),
)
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
    })) ?? [],
)
</script>
<style scoped lang="scss" src="@/styles/admin/admin-section.scss"></style>
