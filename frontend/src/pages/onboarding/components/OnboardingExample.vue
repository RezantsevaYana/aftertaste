<template>
  <div class="onboarding-example">
    <p class="sample-label">Пример записей</p>
    <div class="month-heading"><h2>{{ heading }}</h2><span>{{ pluralize(entries.length, ['запись', 'записи', 'записей']) }}</span></div>
    <!-- Те же строки, что в каталоге; пример не кликается и не попадает в порядок табуляции. -->
    <div class="example-rows" inert>
      <EntryCard v-for="entry in entries" :key="entry.id" :entry="entry" readonly />
    </div>
    <p class="example-caption">{{ section === 'done' ? 'Твоя оценка. Твои впечатления.' : 'Сохрани сейчас — вернись, когда захочется.' }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { EntryCard, type Entry, type EntryStatus } from '@/entities/entry'
import { pluralize } from '@/shared/lib/plural'

const props = defineProps<{
  section: EntryStatus
}>()

const done: Entry[] = [
  { id: 'example-paterson', type: 'film', title: 'Патерсон', director: 'Джим Джармуш', genre: 'Драма', status: 'done', rating: 9, month: '2026-12', review: '' },
  { id: 'example-goldfinch', type: 'book', title: 'Щегол', author: 'Донна Тартт', genre: 'Роман', status: 'done', rating: 10, month: '2026-12', review: '' },
  { id: 'example-blonde', type: 'album', title: 'Blonde', artist: 'Frank Ocean', genre: 'R&B', status: 'done', rating: 8, month: '2026-12', review: '' },
]
const plans: Entry[] = [
  { id: 'example-revizor', type: 'theatre', title: 'Ревизор', venue: 'Театр на Таганке', status: 'plan', plannedDate: '2027-01-14', rating: null, month: null, review: '' },
  { id: 'example-anora', type: 'film', title: 'Анора', director: 'Шон Бейкер', genre: 'Драма', status: 'plan', rating: null, month: null, review: '' },
  { id: 'example-life', type: 'book', title: 'Маленькая жизнь', author: 'Ханья Янагихара', genre: 'Роман', status: 'plan', rating: null, month: null, review: '' },
]
const entries = computed(() => props.section === 'done' ? done : plans)
const heading = computed(() => props.section === 'done' ? 'Декабрь 2026' : 'Планы')
</script>

<style scoped lang="scss" src="@/styles/onboarding/onboarding-example.scss"></style>
