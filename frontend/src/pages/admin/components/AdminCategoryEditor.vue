<template>
  <BaseModal
    ref="modal"
    title="Настройки категории"
    compact
    :before-close="beforeClose"
    @close="emit('close')"
  >
    <form
      id="admin-category-form"
      class="admin-category-form"
      novalidate
      @submit.prevent="save"
    >
      <p class="admin-category-key">Системный тип: {{ category.key }}</p>
      <BaseInput
        id="admin-category-name"
        v-model="draft.name"
        label="Название категории"
        :error="errors.name"
        :disabled="saving"
      />
      <BaseSelect
        id="admin-category-icon"
        v-model="draft.icon"
        label="Иконка"
        :options="iconOptions"
        :disabled="saving"
      />
      <BaseInput
        id="admin-category-order"
        v-model="draft.sortOrder"
        label="Порядок в списке"
        type="number"
        min="0"
        max="10000"
        :error="errors.sortOrder"
        :disabled="saving"
      />
      <label class="admin-checkbox"
        ><input
          v-model="draft.defaultEnabled"
          type="checkbox"
          :disabled="saving"
        /><span
          >Включать у новых пользователей<small
            >Выбор существующих пользователей не изменится.</small
          ></span
        ></label
      >
      <p v-if="error" class="admin-category-error" role="alert">{{ error }}</p>
    </form>
    <template #actions
      ><div class="modal__actions">
        <BaseButton
          variant="secondary"
          :disabled="saving"
          @click="modal?.requestClose()"
          >Отмена</BaseButton
        ><BaseButton
          type="submit"
          form="admin-category-form"
          :loading="saving"
          loading-label="Сохраняем…"
          >Сохранить</BaseButton
        >
      </div></template
    >
  </BaseModal>
  <ConfirmationModal
    v-if="discardOpen"
    title="Отменить изменения?"
    message="Несохранённые настройки категории будут потеряны."
    confirm-label="Отменить изменения"
    cancel-label="Продолжить"
    @confirm="discard"
    @close="discardOpen = false"
  />
</template>
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import useVuelidate from '@vuelidate/core'
import { helpers, maxLength, required } from '@vuelidate/validators'
import {
  BaseButton,
  BaseInput,
  BaseModal,
  BaseSelect,
  ConfirmationModal,
} from '@/shared/ui'
import { contentTypes } from '@/entities/entry'
import { saveAdminCategory, type AdminCategory } from '@/api/admin'
import { dismissModal } from '@/shared/lib/modal'
const props = defineProps<{
  category: AdminCategory
}>()
const emit = defineEmits<{
  close: []
  saved: []
}>()
const modal = ref<InstanceType<typeof BaseModal>>()
const draft = reactive({
  name: props.category.name,
  icon: props.category.icon,
  sortOrder: props.category.sortOrder as string | number,
  defaultEnabled: props.category.defaultEnabled,
})
const saving = ref(false),
  submitted = ref(false),
  error = ref(''),
  discardOpen = ref(false)
const dirty = computed(
  () =>
    draft.name !== props.category.name ||
    draft.icon !== props.category.icon ||
    String(draft.sortOrder) !== String(props.category.sortOrder) ||
    draft.defaultEnabled !== props.category.defaultEnabled,
)
const validation = useVuelidate(
  {
    name: {
      required: helpers.withMessage('Укажи название.', required),
      maxLength: helpers.withMessage('Не больше 60 символов.', maxLength(60)),
    },
    sortOrder: {
      valid: helpers.withMessage(
        'Целое число от 0 до 10000.',
        (value: string | number) =>
          value !== '' &&
          Number.isInteger(Number(value)) &&
          Number(value) >= 0 &&
          Number(value) <= 10000,
      ),
    },
  },
  draft,
)
const errors = computed(() => ({
  name: submitted.value
    ? String(validation.value.name.$errors[0]?.$message ?? '')
    : undefined,
  sortOrder: submitted.value
    ? String(validation.value.sortOrder.$errors[0]?.$message ?? '')
    : undefined,
}))
const iconOptions = computed(() => [
  ...new Map(
    contentTypes.map((type) => [
      type.icon,
      { value: type.icon, label: type.label },
    ]),
  ).values(),
])
function beforeClose() {
  if (saving.value) return false
  if (!dirty.value) return true
  discardOpen.value = true
  return false
}
async function discard() {
  await dismissModal(
    document.querySelector('dialog:has(.confirmation-message)'),
  )
  discardOpen.value = false
  modal.value?.finish()
}
async function save() {
  if (saving.value) return
  submitted.value = true
  if (!(await validation.value.$validate())) return
  saving.value = true
  error.value = ''
  try {
    await saveAdminCategory({
      ...props.category,
      ...draft,
      sortOrder: Number(draft.sortOrder),
    })
    modal.value?.finish(() => emit('saved'))
  } catch (cause) {
    error.value =
      cause instanceof Error ? cause.message : 'Не удалось сохранить категорию'
  } finally {
    saving.value = false
  }
}
function beforeUnload(event: BeforeUnloadEvent) {
  if (dirty.value) event.preventDefault()
}
onMounted(() => window.addEventListener('beforeunload', beforeUnload))
onBeforeUnmount(() => window.removeEventListener('beforeunload', beforeUnload))
</script>
<style
  scoped
  lang="scss"
  src="@/styles/admin/admin-category-editor.scss"
></style>
