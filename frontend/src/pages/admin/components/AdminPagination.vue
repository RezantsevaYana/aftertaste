<template>
  <div class="admin-pagination">
    <p>Всего: {{ total }}</p>
    <div>
      <BaseButton
        size="compact"
        variant="secondary"
        :disabled="loading || page <= 1"
        @click="emit('page', page - 1)"
        ><BaseIcon icon="lucide:chevron-left" />Назад</BaseButton
      ><span>{{ page }} / {{ pages }}</span
      ><BaseButton
        size="compact"
        variant="secondary"
        :disabled="loading || page >= pages"
        @click="emit('page', page + 1)"
        >Дальше<BaseIcon icon="lucide:chevron-right"
      /></BaseButton>
    </div>
  </div>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import { BaseButton, BaseIcon } from '@/shared/ui'
const props = defineProps<{
  total: number
  page: number
  pageSize: number
  loading?: boolean
}>()
const emit = defineEmits<{
  page: [value: number]
}>()
const pages = computed(() =>
  Math.max(1, Math.ceil(props.total / props.pageSize)),
)
</script>
<style scoped lang="scss" src="@/styles/admin/admin-pagination.scss"></style>
