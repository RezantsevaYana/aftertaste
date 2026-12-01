<template>
  <div class="entry-list-skeleton" :class="{ 'entry-list-skeleton--append': append }" role="status" aria-label="Загружаем записи">
    <BaseSkeleton v-if="!append" class="skeleton-heading" />
    <div class="skeleton-grid" aria-hidden="true">
      <div v-for="item in placeholderCount" :key="item" class="skeleton-card">
        <BaseSkeleton class="skeleton-cover" />
        <div class="skeleton-caption">
          <div class="skeleton-copy"><BaseSkeleton class="skeleton-title" /><BaseSkeleton class="skeleton-meta" /><BaseSkeleton class="skeleton-date" /></div>
          <BaseSkeleton class="skeleton-score" />
        </div>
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
const placeholderCount = computed(() => props.count ?? (props.append ? 4 : 12))
</script>

<style scoped lang="scss" src="@/styles/catalog/entry-list-skeleton.scss"></style>
