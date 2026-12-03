<template>
  <BaseModal
    ref="modal"
    title="Удалить аккаунт?"
    compact
    :before-close="canClose"
    @close="emit('close')"
  >
    <form
      id="admin-delete-user"
      class="admin-delete-user"
      novalidate
      @submit.prevent="remove"
    >
      <div class="admin-delete-identity">
        <strong>@{{ user.handle }}</strong
        ><span>{{ user.email }}</span>
      </div>
      <p>
        Профиль, все записи и фотографии, категории, связи с друзьями и
        рекомендации будут удалены. Все сессии закроются. Отменить удаление
        нельзя.
      </p>
      <p class="admin-delete-note">
        Произведения, которые другие пользователи уже сохранили себе, останутся
        в их коллекциях без ссылки на этот аккаунт.
      </p>
      <BaseInput
        id="delete-user-email"
        v-model="confirmation.email"
        label="Email удаляемого аккаунта"
        type="email"
        autocomplete="off"
        :disabled="saving"
        :error="errors.email"
      />
      <div class="admin-delete-check">
        <label
          ><input
            v-model="confirmation.requestConfirmed"
            type="checkbox"
            :disabled="saving"
            :aria-invalid="!!errors.requestConfirmed"
            :aria-describedby="
              errors.requestConfirmed ? 'delete-user-request-error' : undefined
            "
          /><span
            >Запрос на удаление получен от владельца аккаунта.</span
          ></label
        >
        <span
          v-if="errors.requestConfirmed"
          id="delete-user-request-error"
          class="admin-delete-field-error"
          role="alert"
          >{{ errors.requestConfirmed }}</span
        >
      </div>
      <p v-if="error" class="admin-delete-error" role="alert">{{ error }}</p>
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
          form="admin-delete-user"
          :loading="saving"
          loading-label="Удаляем…"
          ><BaseIcon icon="lucide:trash-2" />Удалить аккаунт</BaseButton
        >
      </div></template
    >
  </BaseModal>
</template>
<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import useVuelidate from '@vuelidate/core'
import { helpers } from '@vuelidate/validators'
import { deleteAdminUser, type AdminUser } from '@/api/admin'
import { BaseButton, BaseIcon, BaseInput, BaseModal } from '@/shared/ui'
const props = defineProps<{
  user: AdminUser
}>()
const emit = defineEmits<{
  close: []
  deleted: []
}>()
const modal = ref<InstanceType<typeof BaseModal>>()
const confirmation = reactive({ email: '', requestConfirmed: false })
const saving = ref(false),
  submitted = ref(false),
  error = ref('')
const validation = useVuelidate(
  {
    email: {
      matches: helpers.withMessage(
        'Введи email выбранного аккаунта.',
        (value: string) =>
          value.trim().toLowerCase() === props.user.email.toLowerCase(),
      ),
    },
    requestConfirmed: {
      confirmed: helpers.withMessage(
        'Подтверди обращение владельца.',
        (value: boolean) => value === true,
      ),
    },
  },
  confirmation,
)
const errors = computed(() => ({
  email: submitted.value
    ? String(validation.value.email.$errors[0]?.$message ?? '')
    : undefined,
  requestConfirmed: submitted.value
    ? String(validation.value.requestConfirmed.$errors[0]?.$message ?? '')
    : undefined,
}))
function canClose() {
  return !saving.value
}
async function remove() {
  if (saving.value) return
  submitted.value = true
  if (!(await validation.value.$validate())) return
  saving.value = true
  error.value = ''
  try {
    await deleteAdminUser(
      props.user.id,
      confirmation.email,
      confirmation.requestConfirmed,
    )
    modal.value?.finish(() => emit('deleted'))
  } catch (cause) {
    error.value =
      cause instanceof Error ? cause.message : 'Не удалось удалить аккаунт'
  } finally {
    saving.value = false
  }
}
</script>
<style scoped lang="scss" src="@/styles/admin/admin-delete-user.scss"></style>
