<template>
  <section class="plan-picker-banner" aria-label="Случайный выбор из планов">
    <div class="plan-picker-banner-art" aria-hidden="true">
      <img class="plan-picker-banner-card plan-picker-banner-card--back" src="/category-covers/avant-garde-v1/book.jpg" alt="" width="84" height="56" />
      <img class="plan-picker-banner-card plan-picker-banner-card--middle" src="/category-covers/avant-garde-v1/theatre.jpg" alt="" width="84" height="56" />
      <img class="plan-picker-banner-card plan-picker-banner-card--front" src="/category-covers/avant-garde-v1/film.jpg" alt="" width="84" height="56" />
    </div>
    <div class="plan-picker-banner-copy"><h2>Что выберем сегодня?</h2><p>Твои планы, нужный жанр — и немного случая.</p></div>
    <BaseButton size="compact" variant="secondary" shuffle-hover :disabled="disabled" aria-haspopup="dialog" @click="emit('open')"><BaseIcon icon="lucide:shuffle" />Выбрать за меня</BaseButton>
  </section>
</template>

<script setup lang="ts">
import { BaseButton, BaseIcon } from '@/shared/ui'
defineProps<{
  disabled?: boolean
}>()
const emit = defineEmits<{
  open: []
}>()
</script>

<style scoped lang="scss" src="@/styles/catalog/plan-picker-banner.scss"></style>
