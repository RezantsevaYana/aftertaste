<template>
  <span class="entry-image" aria-hidden="true">
    <!-- Своё фото записи, если есть; не загрузилось или нет — обложка категории. -->
    <LazyImage v-if="photo" class="cover-illustration" :src="photo" alt="">
      <template #fallback><LazyImage class="cover-illustration" :src="coverImage" alt="" /></template>
    </LazyImage>
    <LazyImage v-else class="cover-illustration" :src="coverImage" alt="" />
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { ContentType } from '@/entities/entry/model/entry'
import LazyImage from '@/shared/ui/media/LazyImage.vue'

const props = defineProps<{
  type: ContentType
  /** Главное фото записи; без него — рисунок категории. */
  photo?: string | null
}>()

// Абстрактные рисунки в духе русского авангарда; своих нет у концертов, подкастов и лекций.
const coverImages: Record<ContentType, string> = {
  book: '/category-covers/avant-garde-v1/book.jpg',
  film: '/category-covers/avant-garde-v1/film.jpg',
  series: '/category-covers/avant-garde-v1/series.jpg',
  theatre: '/category-covers/avant-garde-v1/theatre.jpg',
  exhibition: '/category-covers/avant-garde-v1/exhibition.jpg',
  song: '/category-covers/avant-garde-v1/album.jpg',
  album: '/category-covers/avant-garde-v1/album.jpg',
  concert: '/category-covers/avant-garde-v1/album.jpg',
  podcast: '/category-covers/avant-garde-v1/album.jpg',
  lecture: '/category-covers/avant-garde-v1/exhibition.jpg',
  custom: '/category-covers/avant-garde-v1/exhibition.jpg',
}

const coverImage = computed(() => coverImages[props.type])
</script>

<style scoped lang="scss" src="@/styles/catalog/entry-image.scss"></style>
