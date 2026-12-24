<template>
  <article class="social-event" :class="{ 'social-event--fresh': fresh }">
    <button type="button" class="social-event__person" @click="emit('person', event.person.id)">
      <UserAvatar :avatar="event.person.avatar" :first-name="event.person.firstName" :last-name="event.person.lastName" size="medium" />
      <span><strong>{{ personName(event.person) }}</strong><small>{{ date }}</small></span>
    </button>
    <p class="social-event__text">
      <span v-if="fresh" class="social-event__new">Новое</span>{{ text }}
    </p>
  </article>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import type { SocialEvent } from '@/api/social'
import { personName } from '@/entities/person'
import { RATING_MAX, reactionLabels } from '@/entities/entry'
import UserAvatar from '@/shared/ui/avatar/UserAvatar.vue'

const props = defineProps<{
  event: SocialEvent
  fresh?: boolean
}>()
const emit = defineEmits<{ person: [id: string] }>()
const date = computed(() =>
  new Date(props.event.createdAt).toLocaleDateString('ru', { day: 'numeric', month: 'long' }),
)
// Тексты без рода: имя стоит отдельно, событие описано безлично.
const text = computed(() => {
  if (props.event.kind === 'friend') return 'Заявка принята — теперь вы друзья.'
  const title = props.event.work ? `«${props.event.work.title}»` : 'Запись'
  if (props.event.kind === 'reaction')
    return `Реакция «${props.event.reaction ? reactionLabels[props.event.reaction] : 'Реакция'}» на ${title}.`
  if (props.event.kind === 'companion')
    return `Отметка принята: ${title} теперь и в этой коллекции как совместное впечатление${props.event.rating ? ` · ${props.event.rating}/${RATING_MAX}` : ''}.`
  return `Совет принят: ${title} теперь в планах.`
})
</script>
<style scoped lang="scss" src="@/styles/social/social-event-row.scss"></style>
