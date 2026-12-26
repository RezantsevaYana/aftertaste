<template>
  <BaseModal ref="modal" title="С кем" :before-close="beforeClose" @close="emit('close')">
    <p class="social-modal-note">{{ plan ? `Отмеченным ${open ? 'людям с аккаунтом' : 'друзьям'} придёт приглашение пойти вместе — они смогут добавить это в свои планы и увидят, кто ещё идёт. Имена без аккаунта видны только тебе.` : `Отмеченным ${open ? 'людям с аккаунтом' : 'друзьям'} придёт приглашение добавить совместное впечатление. Передадим название, автора, жанр, место и даты — без твоей оценки и отзыва. Фото можно будет взять себе. Отмеченных с аккаунтом видно в записи, имена без аккаунта — только тебе.` }}</p>
    <TransitionGroup tag="div" name="chip" class="companion-chips"><span v-for="(person, index) in draft" :key="person.userId ?? person.name" class="companion-chip">{{ person.name }}<IconButton icon="lucide:x" :label="`Убрать ${person.name}`" :disabled="saving" @click="draft.splice(index, 1)" /></span><span v-if="!draft.length" key="empty" class="social-modal-note">Никто не выбран</span></TransitionGroup>
    <form id="companions-form" class="social-modal-form" novalidate @submit.prevent="submit">
      <BaseInput id="companion-name" v-model="name" label="Имя человека без аккаунта" maxlength="80" :disabled="saving" :error="nameError" @keydown.enter.prevent="addName()" />
      <BaseButton variant="secondary" size="compact" :disabled="saving" @click="addName()">Добавить имя</BaseButton>
      <BaseInput id="companion-search" v-model="query" :label="open ? 'Найти человека с аккаунтом' : 'Найти друга'" type="search" maxlength="100" :disabled="saving" />
      <p v-if="loading" role="status">Ищем людей…</p>
      <template v-for="section in sections" :key="section.key">
        <p v-if="open" class="people-group-title">{{ section.title }}</p>
        <label v-for="person in section.people" :key="person.id" class="companion-choice"><UserAvatar :avatar="person.avatar" :first-name="person.firstName" :last-name="person.lastName" /><span>{{ personName(person) }}<small>@{{ person.handle }}</small></span><input type="checkbox" :checked="selectedIds.has(person.id)" :disabled="saving" @change="toggle(person, $event)" /></label>
        <BaseButton v-if="section.cursor" class="people-group-more" variant="secondary" size="compact" :disabled="loading || saving" @click="load(section.key)">Показать ещё</BaseButton>
      </template>
      <p v-if="!loading && empty" class="social-modal-note">{{ open ? 'Никого не нашли.' : 'Друзей не нашли.' }} Можно вписать имя.</p>
      <p v-if="error || searchError" class="social-error" role="alert">{{ error || searchError }}</p>
    </form>
    <template #actions><div class="modal__actions"><BaseButton variant="secondary" :disabled="saving" @click="modal?.requestClose()">Отмена</BaseButton><BaseButton type="submit" form="companions-form" :loading="saving">{{ entryId ? 'Сохранить' : 'Готово' }}</BaseButton></div></template>
  </BaseModal>
  <ConfirmationModal v-if="confirmLeave" title="Закрыть без сохранения?" message="Отметки не сохранятся." confirm-label="Закрыть" cancel-label="Продолжить" @confirm="resolveLeave(true)" @close="resolveLeave(false)" />
</template>
<script setup lang="ts">
import { computed, ref } from 'vue'
import useVuelidate from '@vuelidate/core'
import { maxLength, required } from '@vuelidate/validators'
import { personName, type SocialPerson } from '@/entities/person'
import { saveCompanions, type Companion } from '@/api/social'
import { usePeoplePicker } from '@/features/people-picker'
import { BaseModal, BaseInput, BaseButton, IconButton, ConfirmationModal } from '@/shared/ui'
import UserAvatar from '@/shared/ui/avatar/UserAvatar.vue'
import { useUnsavedChanges } from '@/shared/composables/useUnsavedChanges'
const props = defineProps<{
  companions: Companion[]
  plan: boolean
  /** Без id список не уходит на сервер: его сохранит форма вместе с записью. */
  entryId?: string
}>()
const emit = defineEmits<{
  close: []
  saved: [companions: Companion[]]
}>()
const draft = ref<Companion[]>(props.companions.map(person => ({ ...person })))
const initial = JSON.stringify(draft.value), name = ref<string | number>(''), attempted = ref(false)
const saving = ref(false), error = ref('')
const { open, query, sections, empty, loading, error: searchError, load } = usePeoplePicker()
const modal = ref<InstanceType<typeof BaseModal>>()
const v$ = useVuelidate({ name: { required, maxLength: maxLength(80) } }, { name })
const nameError = computed(() => attempted.value && v$.value.name.$invalid ? 'Укажи имя от 1 до 80 символов' : '')
const selectedIds = computed(() => new Set(draft.value.map(person => person.userId).filter(Boolean)))
const { canLeave, confirmLeave, resolveLeave } = useUnsavedChanges(computed(() => JSON.stringify(draft.value) !== initial || !!String(name.value).trim()), saving)
function beforeClose() { if (saving.value) return false; void canLeave().then(allowed => { if (allowed) modal.value?.finish() }); return false }
async function addName() {
  attempted.value = true
  if (!await v$.value.$validate()) return false
  const value = String(name.value).trim()
  if (!value) return false
  if (draft.value.length >= 20) { error.value = 'Можно отметить до 20 человек'; return false }
  if (!draft.value.some(person => person.name.toLocaleLowerCase('ru') === value.toLocaleLowerCase('ru'))) draft.value.push({ userId: null, name: value })
  name.value = ''; attempted.value = false; return true
}
function toggle(person: SocialPerson, event: Event) {
  const input = event.target as HTMLInputElement
  const selected = input.checked
  if (selected && draft.value.length < 20) draft.value.push({ userId: person.id, name: personName(person) })
  else if (!selected) draft.value = draft.value.filter(item => item.userId !== person.id)
  else { input.checked = false; error.value = 'Можно отметить до 20 человек' }
}
async function submit() {
  if (saving.value) return
  if (String(name.value).trim() && !await addName()) return
  saving.value = true; error.value = ''
  try { const companions = props.entryId ? (await saveCompanions(props.entryId, draft.value)).companions : draft.value; emit('saved', companions); modal.value?.finish() }
  catch (cause) { error.value = cause instanceof Error ? cause.message : 'Не удалось сохранить пометку' }
  finally { saving.value = false }
}
defineExpose({ canLeave })
</script>
<style scoped lang="scss" src="@/styles/social/social-entry-modal.scss"></style>
