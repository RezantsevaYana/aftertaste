<template>
  <!-- Чужая запись: можно поставить одну реакцию, рядом — сколько их у каждой. -->
  <section v-if="!own && summary" class="entry-reactions" aria-label="Реакции">
    <div class="entry-reactions__chips" role="group" aria-label="Твоя реакция">
      <button
        v-for="kind in reactionKinds"
        :key="kind"
        type="button"
        class="entry-reaction"
        :class="`entry-reaction--${kind}`"
        :aria-pressed="summary.mine === kind"
        :aria-label="summary.counts[kind] ? `${reactionLabels[kind]}: ${summary.counts[kind]}` : reactionLabels[kind]"
        :title="reactionLabels[kind]"
        :disabled="saving"
        @click="toggle(kind)"
      >
        <BaseIcon :icon="reactionIcons[kind]" /><span v-if="summary.counts[kind]" class="entry-reaction__count" aria-hidden="true">{{ summary.counts[kind] }}</span>
      </button>
    </div>
    <p v-if="error" class="entry-reactions__error" role="alert">{{ error }}</p>
  </section>
  <!-- Своя запись: кто и как отреагировал; пока реакций нет — ничего не показываем. -->
  <section v-else-if="own && summary?.people?.length" class="entry-reactions entry-reactions--own" aria-label="Реакции">
    <h3 class="entry-reactions__title">Реакции</h3>
    <ul class="entry-reactions__people">
      <li v-for="item in summary.people" :key="item.person.id">
        <UserAvatar :avatar="item.person.avatar" :first-name="item.person.firstName" :last-name="item.person.lastName" />
        <span class="entry-reactions__name">{{ personName(item.person) }}</span>
        <span class="entry-reactions__kind" :class="`entry-reactions__kind--${item.kind}`"><BaseIcon :icon="reactionIcons[item.kind]" />{{ reactionLabels[item.kind] }}</span>
      </li>
    </ul>
  </section>
</template>
<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { reactionIcons, reactionKinds, reactionLabels, type ReactionKind } from '@/entities/entry'
import { BaseIcon } from '@/shared/ui'
import { personName } from '@/entities/person'
import { loadReactions, removeReaction, setReaction, type ReactionSummary } from '@/api/social'
import UserAvatar from '@/shared/ui/avatar/UserAvatar.vue'

const props = defineProps<{
  entryId: string
  /** Своя запись: список, кто отреагировал, без кнопок. */
  own?: boolean
}>()
const summary = ref<ReactionSummary>()
const saving = ref(false), error = ref('')
let version = 0

async function load() {
  const current = ++version
  // Реакции — дополнение к записи: если не загрузились, окно просто без них.
  try { const result = await loadReactions(props.entryId); if (current === version) summary.value = result }
  catch { if (current === version) summary.value = undefined }
}
async function toggle(kind: ReactionKind) {
  if (!summary.value || saving.value) return
  const before = summary.value
  const removing = before.mine === kind
  // Сразу показываем результат, при ошибке возвращаем как было.
  const counts = { ...before.counts }
  if (before.mine) counts[before.mine] = Math.max(0, counts[before.mine] - 1)
  if (!removing) counts[kind]++
  summary.value = { ...before, counts, mine: removing ? null : kind }
  saving.value = true; error.value = ''
  try {
    if (removing) await removeReaction(props.entryId)
    else summary.value = await setReaction(props.entryId, kind)
  } catch (cause) {
    summary.value = before
    error.value = cause instanceof Error ? cause.message : 'Не удалось сохранить реакцию'
  } finally {
    saving.value = false
  }
}
watch(() => props.entryId, () => { summary.value = undefined; void load() })
onMounted(() => void load())
</script>
<style scoped lang="scss" src="@/styles/social/entry-reactions.scss"></style>
