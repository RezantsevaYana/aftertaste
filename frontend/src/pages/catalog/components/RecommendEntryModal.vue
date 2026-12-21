<template>
  <BaseModal ref="modal" title="Порекомендовать" :before-close="beforeClose" @close="emit('close')">
    <p class="social-modal-work">{{ entry.title }}</p>
    <p class="social-modal-note">Выбери одного или нескольких друзей. Совет появится у них в «Уведомлениях» — с твоей оценкой и ссылкой на запись.</p>
    <form id="recommend-entry-form" class="social-modal-form" novalidate @submit.prevent="submit">
      <BaseInput id="friend-search" v-model="query" label="Найти друга по имени или нику" type="search" maxlength="100" :disabled="saving" />
      <p v-if="loading" role="status" class="social-modal-note">Ищем друзей…</p>
      <fieldset class="recipient-list" :aria-invalid="!!recipientError" aria-describedby="recommend-recipient-error">
        <legend class="visually-hidden">Кому</legend>
        <label v-for="person in friends" :key="person.id" class="companion-choice" :class="{ 'companion-choice--disabled': !!blocked(person.id) }">
          <UserAvatar :avatar="person.avatar" :first-name="person.firstName" :last-name="person.lastName" />
          <span>{{ personName(person) }}<small>{{ blocked(person.id) ?? hint(person.id) ?? `@${person.handle}` }}</small></span>
          <input type="checkbox" :checked="selected.has(person.id)" :disabled="saving || !!blocked(person.id)" @change="toggle(person.id)" />
        </label>
      </fieldset>
      <p v-if="recipientError" id="recommend-recipient-error" class="social-error" role="alert">{{ recipientError }}</p>
      <BaseButton v-if="cursor" size="compact" variant="secondary" :disabled="loading || saving" @click="load(true)">Показать ещё друзей</BaseButton>
      <p v-if="!loading && !friends.length" class="social-modal-note">{{ query ? 'Друга с таким именем не нашли.' : 'Пока нет друзей. Сначала добавь человека в разделе «Люди».' }}</p>
      <BaseTextarea id="recommend-note" v-model="note" label="Сообщение" maxlength="500" :error="noteError" :disabled="saving" />
      <p v-if="error" class="social-error" role="alert">{{ error }}</p>
    </form>
    <template #actions><div class="modal__actions"><BaseButton variant="secondary" :disabled="saving" @click="modal?.requestClose()">Отмена</BaseButton><BaseButton type="submit" form="recommend-entry-form" :loading="saving" :disabled="!friends.length">{{ selected.size > 1 ? `Отправить · ${selected.size}` : 'Отправить' }}</BaseButton></div></template>
  </BaseModal>
  <ConfirmationModal v-if="confirmLeave" title="Закрыть без отправки?" message="Выбор и сообщение не сохранятся." confirm-label="Закрыть" cancel-label="Продолжить" @confirm="resolveLeave(true)" @close="resolveLeave(false)" />
</template>
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Entry } from '@/entities/entry'
import { personName, type SocialPerson } from '@/entities/person'
import { findPeople, sendRecommendation, type SentStatus } from '@/api/social'
import { BaseModal, BaseInput, BaseTextarea, BaseButton, ConfirmationModal } from '@/shared/ui'
import UserAvatar from '@/shared/ui/avatar/UserAvatar.vue'
import { useUnsavedChanges } from '@/shared/composables/useUnsavedChanges'
import { useSocialStore } from '@/stores/social'
const props = defineProps<{
  entry: Entry
}>()
const emit = defineEmits<{
  close: []
  sent: [count: number]
}>()
const modal = ref<InstanceType<typeof BaseModal>>(), note = ref(''), query = ref<string | number>('')
const selected = ref(new Set<string>())
const friends = ref<SocialPerson[]>([]), cursor = ref<string | null>(null), loading = ref(false), saving = ref(false), attempted = ref(false), error = ref('')
let version = 0, timer: ReturnType<typeof setTimeout> | undefined
const social = useSocialStore()
// Что уже случилось с этим советом у каждого друга: повторно отправить можно только после отказа.
const previous = computed(() => new Map(social.sent.filter(item => item.entryId === props.entry.id).map(item => [item.person.id, item.status])))
const answers: Partial<Record<SentStatus, string>> = {
  pending: 'Совет ждёт ответа',
  accepted: 'Уже в планах',
  completed: 'Уже во впечатлениях',
  known: 'Уже знакомо',
}
const blocked = (id: string) => answers[previous.value.get(id) ?? 'closed']
const hint = (id: string) => previous.value.get(id) === 'declined' ? 'Раньше отклонено — можно отправить снова' : undefined
const recipientError = computed(() => attempted.value && !selected.value.size ? 'Выбери хотя бы одного друга' : '')
const noteError = computed(() => attempted.value && note.value.length > 500 ? 'Не больше 500 символов' : '')
const { canLeave, confirmLeave, resolveLeave } = useUnsavedChanges(computed(() => !!selected.value.size || !!note.value.trim()), saving)
function beforeClose() { if (saving.value) return false; void canLeave().then(allowed => { if (allowed) modal.value?.finish() }); return false }
function toggle(id: string) {
  const next = new Set(selected.value)
  if (next.has(id)) next.delete(id)
  else if (next.size < 20) next.add(id)
  else error.value = 'Можно выбрать до 20 друзей'
  selected.value = next
}
async function load(more = false) {
  const current = ++version; loading.value = true; error.value = ''
  try { const result = await findPeople('friends', String(query.value), more ? cursor.value ?? undefined : undefined); if (current === version) { friends.value = more ? [...friends.value, ...result.users] : result.users; cursor.value = result.nextCursor } }
  catch (cause) { if (current === version) error.value = cause instanceof Error ? cause.message : 'Не удалось загрузить друзей' }
  finally { if (current === version) loading.value = false }
}
async function submit() {
  if (saving.value) return
  attempted.value = true; error.value = ''
  if (!selected.value.size || note.value.length > 500) return
  saving.value = true
  try {
    const result = await sendRecommendation(props.entry.id, [...selected.value], note.value.trim())
    await social.load()
    emit('sent', result.sent.length)
    modal.value?.finish()
  }
  catch (cause) { error.value = cause instanceof Error ? cause.message : 'Не удалось отправить рекомендацию' }
  finally { saving.value = false }
}
// Поиск меняет список, но выбранные друзья остаются выбранными.
watch(query, () => { clearTimeout(timer); version++; timer = setTimeout(() => void load(), 250) })
onMounted(() => { void load(); if (!social.ready) void social.load() })
onBeforeUnmount(() => { version++; clearTimeout(timer) })
defineExpose({ canLeave })
</script>
<style scoped lang="scss" src="@/styles/social/social-entry-modal.scss"></style>
