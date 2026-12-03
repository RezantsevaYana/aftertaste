<template>
  <div class="onboarding-example">
    <p class="sample-label">Пример записи</p>
    <article class="example-card">
      <EntryImage type="film" />
      <div class="example-copy">
        <div class="example-heading"><h2>Патерсон</h2><strong v-if="section === 'done'">9<small> / 10</small></strong></div>
        <p>Джим Джармуш · Фильм</p>
        <p class="example-note">{{ section === 'done' ? 'Кино, после которого замечаешь больше в обычном дне.' : 'На спокойный вечер, когда никуда не нужно спешить.' }}</p>
      </div>
    </article>
    <p class="example-caption">{{ section === 'done' ? 'Твоя оценка. Твои впечатления.' : 'Сохрани сейчас — вернись, когда захочется.' }}</p>
  </div>
</template>

<script setup lang="ts">
import { EntryImage, type EntryStatus } from '@/entities/entry'

defineProps<{
  section: EntryStatus
}>()
</script>

<style scoped lang="scss" src="@/styles/onboarding/onboarding-example.scss"></style>
