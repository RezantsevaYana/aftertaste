<template>
  <section class="admin-section" aria-labelledby="admin-entries-title">
    <div class="admin-section-heading">
      <h1 id="admin-entries-title">Все записи</h1>
      <p>Нажми на название, чтобы посмотреть подробности записи.</p>
    </div>
    <div class="admin-filters admin-filters--three">
      <BaseInput
        id="admin-entry-search"
        v-model="q"
        label="Название, email или ник владельца"
        type="search"
      /><BaseSelect
        id="admin-entry-status"
        v-model="status"
        label="Состояние"
        :options="statusOptions"
      /><BaseSelect
        id="admin-entry-category"
        v-model="category"
        label="Категория"
        :options="categoryOptions"
      />
    </div>
    <p v-if="error" class="admin-error" role="alert">
      {{ error }}
      <BaseButton variant="text" @click="refresh">Повторить</BaseButton>
    </p>
    <p v-if="loading" class="admin-loading" role="status">Загружаем записи…</p>
    <div
      class="admin-table-wrap"
      tabindex="0"
      aria-label="Таблица записей"
      :aria-busy="loading"
    >
      <table class="admin-table" role="table">
        <thead role="rowgroup">
          <tr role="row">
            <th scope="col" role="columnheader">Название</th>
            <th scope="col" role="columnheader">Владелец</th>
            <th scope="col" role="columnheader">Категория</th>
            <th scope="col" role="columnheader">Состояние</th>
            <th scope="col" role="columnheader">Оценка</th>
            <th scope="col" role="columnheader">Добавлено</th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          <tr role="row" v-for="item in rows" :key="item.id">
            <td role="cell" data-label="Название">
              <button
                class="admin-entry-link"
                type="button"
                @click="selectedId = item.id"
              >
                {{ item.title }}</button
              ><small v-if="item.genre">{{ item.genre }}</small>
            </td>
            <td role="cell" data-label="Владелец" data-wide>
              <template v-if="item.user"
                >@{{ item.user.handle
                }}<small>{{ item.user.email }}</small></template
              ><span v-else class="admin-muted">Без владельца</span>
            </td>
            <td role="cell" data-label="Категория">{{ item.categoryLabel }}</td>
            <td role="cell" data-label="Состояние">
              {{ item.status === 'plan' ? 'В планах' : 'Впечатление' }}
            </td>
            <td role="cell" data-label="Оценка">{{ item.rating ?? '—' }}</td>
            <td role="cell" data-label="Добавлено">{{ item.dateLabel }}</td>
          </tr>
          <tr role="row" v-if="!loading && !rows.length">
            <td colspan="6" class="admin-empty">Записи не найдены</td>
          </tr>
        </tbody>
      </table>
    </div>
    <AdminEntryDetails
      v-if="selectedId"
      :entry-id="selectedId"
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
import { adminEntries, type AdminCategory } from '@/api/admin'
import { BaseInput, BaseSelect, BaseButton } from '@/shared/ui'
import { useAdminList } from '@/pages/admin/composables/useAdminList'
import AdminEntryDetails from '@/pages/admin/components/AdminEntryDetails.vue'
import AdminPagination from '@/pages/admin/components/AdminPagination.vue'
const props = defineProps<{
  categories: AdminCategory[]
}>()
const selectedId = ref<string>()
const q = ref<string | number>(''),
  status = ref(''),
  category = ref('')
const { data, page, loading, error, refresh } = useAdminList(
  adminEntries,
  computed(() => ({
    q: String(q.value),
    status: status.value,
    category: category.value,
  })),
)
const categoryOptions = computed(() => [
  { value: '', label: 'Все категории' },
  ...props.categories.map((item) => ({ value: item.key, label: item.name })),
  { value: 'custom', label: 'Свои категории' },
])
const rows = computed(
  () =>
    data.value?.items.map((item) => ({
      ...item,
      categoryLabel:
        item.customCategory?.name ??
        props.categories.find(
          (category) =>
            category.key ===
            (['song', 'album'].includes(item.type) ? 'music' : item.type),
        )?.name ??
        item.type,
      dateLabel: new Date(item.createdAt).toLocaleDateString('ru-RU'),
    })) ?? [],
)
const statusOptions = [
  { value: '', label: 'Все состояния' },
  { value: 'done', label: 'Впечатления' },
  { value: 'plan', label: 'Планы' },
]
</script>
<style scoped lang="scss" src="@/styles/admin/admin-section.scss"></style>
