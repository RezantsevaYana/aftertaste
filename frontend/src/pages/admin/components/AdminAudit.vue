<template>
  <section class="admin-section" aria-labelledby="admin-audit-title">
    <div class="admin-section-heading">
      <h1 id="admin-audit-title">Журнал действий</h1>
      <p>
        Изменения доступа и настроек категорий. Журнал доступен только для
        чтения.
      </p>
    </div>
    <p v-if="error" class="admin-error" role="alert">
      {{ error }}
      <BaseButton variant="text" @click="refresh">Повторить</BaseButton>
    </p>
    <p v-if="loading" class="admin-loading" role="status">Загружаем журнал…</p>
    <div class="admin-table-wrap" tabindex="0" aria-label="Журнал действий">
      <table class="admin-table" role="table">
        <thead role="rowgroup">
          <tr role="row">
            <th scope="col" role="columnheader">Когда</th>
            <th scope="col" role="columnheader">Кто</th>
            <th scope="col" role="columnheader">Действие</th>
            <th scope="col" role="columnheader">Объект</th>
            <th scope="col" role="columnheader">Изменения</th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          <tr role="row" v-for="item in rows" :key="item.id">
            <td role="cell" data-label="Когда">{{ item.dateLabel }}</td>
            <td role="cell" data-label="Кто">
              {{ item.actor ? `@${item.actor.handle}` : 'Системная команда' }}
            </td>
            <td role="cell" data-label="Действие">{{ item.actionLabel }}</td>
            <td role="cell" data-label="Объект" data-wide>
              <span class="admin-muted">{{
                item.targetType === 'user' ? 'Пользователь' : 'Категория'
              }}</span
              ><small>{{ item.targetId }}</small>
            </td>
            <td role="cell" data-label="Изменения" data-wide>
              <details>
                <summary>Посмотреть</summary>
                <pre>{{ item.changeLabel }}</pre>
              </details>
            </td>
          </tr>
          <tr role="row" v-if="!loading && !rows.length">
            <td colspan="5" class="admin-empty">Изменений пока нет</td>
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
  </section>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import { adminAudit } from '@/api/admin'
import { BaseButton } from '@/shared/ui'
import { useAdminList } from '@/pages/admin/composables/useAdminList'
import AdminPagination from '@/pages/admin/components/AdminPagination.vue'
const { data, page, loading, error, refresh } = useAdminList(
  adminAudit,
  computed(() => ({})),
)
const actionLabels: Record<string, string> = {
  'user.delete': 'Удаление по обращению владельца',
  'user.block': 'Блокировка',
  'user.unblock': 'Восстановление доступа',
  'category.update': 'Настройка категории',
  'feedback.resolve': 'Сообщение отмечено сделанным',
  'feedback.reopen': 'Сообщение возвращено в работу',
  'feedback.delete': 'Удаление сообщения',
  'admin.grant': 'Выдача прав администратора',
}
const rows = computed(
  () =>
    data.value?.items.map((item) => ({
      ...item,
      dateLabel: new Date(item.createdAt).toLocaleString('ru-RU'),
      actionLabel: actionLabels[item.action] ?? item.action,
      changeLabel: JSON.stringify(
        { Было: item.before, Стало: item.after },
        null,
        2,
      ),
    })) ?? [],
)
</script>
<style scoped lang="scss" src="@/styles/admin/admin-section.scss"></style>
