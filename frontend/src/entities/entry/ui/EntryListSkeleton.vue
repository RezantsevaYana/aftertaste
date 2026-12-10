<template>
  <div class="entry-list-skeleton" :class="{ 'entry-list-skeleton--append': append }" role="status" aria-label="Загружаем записи">
    <div v-if="!append" class="skeleton-heading" aria-hidden="true"><BaseSkeleton class="skeleton-month" /><BaseSkeleton class="skeleton-count" /></div>
    <div class="skeleton-grid" aria-hidden="true">
      <div v-for="item in placeholderCount" :key="item" class="skeleton-row" :style="{ '--skeleton-delay': `${(item - 1) * 60}ms` }">
        <BaseSkeleton class="skeleton-cover" />
        <div class="skeleton-copy">
          <BaseSkeleton class="skeleton-kind" />
          <BaseSkeleton class="skeleton-title" />
          <BaseSkeleton class="skeleton-meta" />
        </div>
        <BaseSkeleton class="skeleton-score" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import BaseSkeleton from '@/shared/ui/feedback/BaseSkeleton.vue'

const props = defineProps<{
  append?: boolean
  count?: number
}>()
const placeholderCount = computed(() => Math.min(props.count ?? 8, props.append ? 4 : 8))
</script>

<style scoped lang="scss" src="@/styles/catalog/entry-list-skeleton.scss"></style>
