<template>
  <span class="entry-image" aria-hidden="true">
    <LazyImage class="cover-illustration" :src="coverImage" alt="" />
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { ContentType } from '@/entities/entry/model/entry'
import LazyImage from '@/shared/ui/media/LazyImage.vue'

const props = defineProps<{
  type: ContentType
}>()

const coverImages: Record<ContentType, string> = {
  book: '/category-covers/joyful-v1/book.jpg',
  film: '/category-covers/joyful-v1/film.jpg',
  series: '/category-covers/joyful-v1/series.jpg',
  theatre: '/category-covers/joyful-v1/theatre.jpg',
  exhibition: '/category-covers/joyful-v1/exhibition.jpg',
  song: '/category-covers/joyful-v1/album.jpg',
  album: '/category-covers/joyful-v1/album.jpg',
  concert: '/category-covers/joyful-v1/concert.jpg',
  podcast: '/category-covers/joyful-v1/podcast.jpg',
  lecture: '/category-covers/joyful-v1/lecture.jpg',
  custom: '/category-covers/joyful-v1/exhibition.jpg',
}

const coverImage = computed(() => coverImages[props.type])
</script>

<style scoped lang="scss" src="@/styles/catalog/entry-image.scss"></style>
