<template>
  <section class="admin-section" aria-labelledby="admin-categories-title">
    <div class="admin-section-heading">
      <h1 id="admin-categories-title">Категории</h1>
      <p>
        Общие названия, иконки и порядок. Настройка включения по умолчанию
        действует только для новых аккаунтов.
      </p>
    </div>
    <p v-if="error" class="admin-error" role="alert">
      {{ error }}
      <BaseButton variant="text" @click="refresh">Повторить</BaseButton>
    </p>
    <p v-if="loading" class="admin-loading" role="status">
      Загружаем категории…
    </p>
    <div class="admin-table-wrap" tabindex="0" aria-label="Дефолтные категории">
      <table class="admin-table" role="table">
        <thead role="rowgroup">
          <tr role="row">
            <th scope="col" role="columnheader">Название</th>
            <th scope="col" role="columnheader">Тип</th>
            <th scope="col" role="columnheader">Порядок</th>
            <th scope="col" role="columnheader">Для новых аккаунтов</th>
            <th scope="col" role="columnheader">Записей</th>
            <th scope="col" role="columnheader">Действие</th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          <tr role="row" v-for="item in data?.defaults ?? []" :key="item.key">
            <td role="cell" data-label="Название">
              <span class="admin-category-label"
                ><BaseIcon :icon="item.icon" />{{ item.name }}</span
              >
            </td>
            <td role="cell" data-label="Тип">
              <code>{{ item.key }}</code>
            </td>
            <td role="cell" data-label="Порядок">{{ item.sortOrder }}</td>
            <td role="cell" data-label="Для новых аккаунтов" data-wide>
              {{ item.defaultEnabled ? 'Включена' : 'Выключена' }}
            </td>
            <td role="cell" data-label="Записей">{{ item.count }}</td>
            <td role="cell" data-label="Действие" data-actions>
              <BaseButton
                variant="text"
                size="compact"
                :disabled="loading"
                @click="editing = item"
                >Настроить</BaseButton
              >
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div class="admin-section-heading admin-section-heading--sub">
      <h3>Категории пользователей</h3>
      <p>Обзор без изменения личных настроек пользователей.</p>
    </div>
    <div class="admin-filters">
      <BaseInput
        id="admin-custom-category-search"
        v-model="q"
        label="Название категории или ник владельца"
        type="search"
      />
    </div>
    <div
      class="admin-table-wrap"
      tabindex="0"
      aria-label="Категории пользователей"
    >
      <table class="admin-table" role="table">
        <thead role="rowgroup">
          <tr role="row">
            <th scope="col" role="columnheader">Категория</th>
            <th scope="col" role="columnheader">Владелец</th>
            <th scope="col" role="columnheader">Записей</th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          <tr role="row" v-for="item in data?.custom ?? []" :key="item.id">
            <td role="cell" data-label="Категория">{{ item.name }}</td>
            <td role="cell" data-label="Владелец" data-wide>
              @{{ item.user.handle }}
            </td>
            <td role="cell" data-label="Записей">{{ item._count.entries }}</td>
          </tr>
          <tr role="row" v-if="!loading && !data?.custom.length">
            <td colspan="3" class="admin-empty">Категорий не найдено</td>
          </tr>
        </tbody>
      </table>
    </div>
    <AdminPagination
      v-if="data"
      :page="page"
      :total="data.customTotal"
      :page-size="data.pageSize"
      :loading="loading"
      @page="page = $event"
    />
    <AdminCategoryEditor
      v-if="editing"
      :category="editing"
      @close="editing = undefined"
      @saved="saved"
    />
    <BaseToast v-if="toast" :message="toast" @close="toast = ''" />
  </section>
</template>
<script setup lang="ts">
import { computed, ref } from 'vue'
import { adminCategories, type AdminCategory } from '@/api/admin'
import { BaseButton, BaseIcon, BaseInput, BaseToast } from '@/shared/ui'
import { useAdminList } from '@/pages/admin/composables/useAdminList'
import AdminCategoryEditor from '@/pages/admin/components/AdminCategoryEditor.vue'
import AdminPagination from '@/pages/admin/components/AdminPagination.vue'
const emit = defineEmits<{
  changed: []
}>()
const q = ref<string | number>(''),
  editing = ref<AdminCategory>(),
  toast = ref('')
const { data, page, loading, error, refresh } = useAdminList(
  adminCategories,
  computed(() => ({ q: String(q.value) })),
)
async function saved() {
  toast.value = 'Настройки категории сохранены'
  await refresh()
  emit('changed')
}
</script>
<style scoped lang="scss" src="@/styles/admin/admin-section.scss"></style>
