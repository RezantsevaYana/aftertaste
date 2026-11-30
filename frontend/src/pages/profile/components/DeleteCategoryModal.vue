<template>
  <BaseModal ref="modal" title="Удалить категорию?" compact :before-close="() => !deleting" @close="emit('close')">
    <form id="delete-category-form" class="delete-category" novalidate @submit.prevent="remove">
      <p class="delete-category-summary">Категория «{{ category.name }}» исчезнет из твоей коллекции.</p>
      <template v-if="entryCount">
        <p>В ней {{ countLabel }}. Что с ними сделать?</p>
        <div class="delete-category-choice">
        <fieldset :disabled="deleting" class="delete-category-options" aria-label="Что сделать с записями" :aria-invalid="!!actionError" :aria-describedby="actionError ? 'delete-category-action-error' : undefined">
          <div class="delete-category-option">
            <label><input v-model="action" type="radio" value="move" name="category-entries" aria-controls="category-transfer" />Перенести в другую категорию</label>
            <div id="category-transfer" class="delete-category-disclosure" :class="{ 'is-open': action === 'move' }" :inert="action !== 'move'" :aria-hidden="action !== 'move'">
              <div class="delete-category-disclosure-inner">
                <div class="delete-category-target">
                  <BaseSelect id="delete-category-target" v-model="target" label="Куда перенести" :options="targetOptions" :disabled="deleting || action !== 'move'" :error="targetError" />
                  <p class="delete-category-hint">{{ transferHint }}</p>
                </div>
              </div>
            </div>
          </div>
          <div class="delete-category-option">
            <label><input v-model="action" type="radio" value="delete" name="category-entries" aria-controls="category-delete-warning" />Удалить вместе с категорией</label>
            <div id="category-delete-warning" class="delete-category-disclosure" :class="{ 'is-open': action === 'delete' }" :inert="action !== 'delete'" :aria-hidden="action !== 'delete'">
              <div class="delete-category-disclosure-inner">
                <p class="delete-category-warning">Будут удалены {{ countLabel }} со всеми отзывами и фотографиями. Восстановить их не получится.</p>
              </div>
            </div>
          </div>
        </fieldset>
        <p v-if="actionError" id="delete-category-action-error" class="delete-category-choice-error">{{ actionError }}</p>
        </div>
      </template>
      <p v-else class="delete-category-hint">В категории нет записей. Это действие нельзя отменить.</p>
      <p v-if="error" class="delete-category-error" role="alert">{{ error }}</p>
    </form>
    <template #actions>
      <div class="modal__actions">
        <BaseButton variant="secondary" :disabled="deleting" @click="modal?.requestClose()">Отмена</BaseButton>
        <BaseButton type="submit" form="delete-category-form" :loading="deleting" loading-label="Удаляем…">{{ confirmLabel }}</BaseButton>
      </div>
    </template>
  </BaseModal>
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import useVuelidate from '@vuelidate/core'
import { requiredIf } from '@vuelidate/validators'
import type { AccountCategory } from '@/api/account'
import type { CatalogCategory } from '@/entities/entry'
import { usePreferencesStore } from '@/stores/preferences'
import { useSocialStore } from '@/stores/social'
import BaseModal from '@/shared/ui/modals/BaseModal.vue'
import BaseButton from '@/shared/ui/buttons/BaseButton.vue'
import BaseSelect from '@/shared/ui/form/BaseSelect.vue'

const props = defineProps<{
  category: AccountCategory
}>()
const emit = defineEmits<{
  close: []
  deleted: []
}>()
const modal = ref<InstanceType<typeof BaseModal>>()
const preferences = usePreferencesStore()
const social = useSocialStore()
const entryCount = computed(() => preferences.categories.find(category => category.key === props.category.key)?.count ?? props.category.count)
const action = ref<'move' | 'delete' | ''>('')
const target = ref<CatalogCategory | ''>('')
const deleting = ref(false)
const attempted = ref(false)
const error = ref('')
const targetOptions = computed(() => preferences.enabledCategories
  .filter(category => category.key !== props.category.key)
  .map(category => ({ value: category.key, label: category.name })))
const countLabel = computed(() => {
  const form = new Intl.PluralRules('ru').select(entryCount.value)
  return `${entryCount.value} ${form === 'one' ? 'запись' : form === 'few' ? 'записи' : 'записей'}`
})
const transferHint = computed(() => !targetOptions.value.length
  ? 'Нет других активных категорий. Включи или создай категорию для переноса.'
  : target.value === 'music'
    ? 'Записи станут песнями, данные сохранятся. Приватность отзывов — по правилам «Музыки», если не задана лично.'
    : 'Все данные сохранятся, тип изменится. Приватность отзывов — по правилам новой категории, если не задана лично.')
const confirmLabel = computed(() => !entryCount.value ? 'Удалить категорию' : action.value === 'move' ? 'Перенести и удалить' : action.value === 'delete' ? 'Удалить всё' : 'Продолжить')
const rules = {
  action: { required: requiredIf(() => entryCount.value > 0) },
  target: { required: requiredIf(() => entryCount.value > 0 && action.value === 'move') },
}
const v$ = useVuelidate(rules, { action, target })
const actionError = computed(() => attempted.value && v$.value.action.$invalid ? 'Выбери, что сделать с записями' : '')
const targetError = computed(() => attempted.value && v$.value.target.$invalid ? 'Выбери категорию для переноса' : '')

async function remove() {
  if (deleting.value || preferences.saving) return
  attempted.value = true
  if (!await v$.value.$validate()) {
    await nextTick()
    if (actionError.value) document.querySelector<HTMLInputElement>('input[name="category-entries"]')?.focus()
    else document.getElementById('delete-category-target')?.focus()
    return
  }
  deleting.value = true
  error.value = ''
  try {
    await preferences.removeCategory(props.category.key, {
      expectedCount: entryCount.value,
      ...(entryCount.value && action.value ? { entries: action.value } : {}),
      ...(entryCount.value && action.value === 'move' && target.value ? { targetKey: target.value } : {}),
    })
    await social.catalogChanged()
    void social.load()
    modal.value?.finish(() => emit('deleted'))
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Не удалось удалить категорию'
    await preferences.load()
  } finally { deleting.value = false }
}
</script>

<style scoped lang="scss" src="@/styles/auth/delete-category-modal.scss"></style>
