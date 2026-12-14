<template>
  <section class="password-section delete-account" aria-labelledby="delete-account-title">
    <div class="password-section-heading">
      <h2 id="delete-account-title">Удаление аккаунта</h2>
      <p>Удалим профиль, все записи и фото, категории, друзей, подписки и советы. Отменить это нельзя. Копии, которые друзья уже сохранили себе, останутся у них без ссылки на твой профиль.</p>
    </div>
    <form class="password-form" novalidate @submit.prevent="ask">
      <BaseInput id="delete-account-password" v-model="password" label="Пароль для подтверждения" type="password" autocomplete="current-password" :disabled="deleting" :error="passwordError" />
      <p v-if="error" class="password-error" role="alert">{{ error }}</p>
      <div class="password-save-row"><BaseButton type="submit" variant="secondary" :disabled="deleting">Удалить аккаунт</BaseButton></div>
    </form>
    <ConfirmationModal
      v-if="confirming"
      title="Удалить аккаунт навсегда?"
      message="Записи, фото и связи с друзьями исчезнут без возможности восстановления."
      confirm-label="Удалить навсегда"
      cancel-label="Оставить аккаунт"
      :loading="deleting"
      loading-label="Удаляем…"
      @confirm="remove"
      @close="confirming = false"
    />
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { deleteAccount } from '@/api/auth'
import { useAuthStore } from '@/stores/auth'
import BaseInput from '@/shared/ui/form/BaseInput.vue'
import BaseButton from '@/shared/ui/buttons/BaseButton.vue'
import ConfirmationModal from '@/shared/ui/modals/ConfirmationModal.vue'

const auth = useAuthStore()
const password = ref<string | number>('')
const attempted = ref(false), confirming = ref(false), deleting = ref(false), error = ref('')
const passwordError = computed(() => attempted.value && !String(password.value) ? 'Введи пароль' : '')
function ask() {
  attempted.value = true
  error.value = ''
  if (!passwordError.value) confirming.value = true
}
async function remove() {
  if (deleting.value) return
  deleting.value = true
  try {
    await deleteAccount(String(password.value))
    confirming.value = false
    auth.expire()
  } catch (cause) {
    confirming.value = false
    error.value = cause instanceof Error ? cause.message : 'Не удалось удалить аккаунт'
  } finally {
    deleting.value = false
  }
}
</script>

<style scoped lang="scss" src="@/styles/auth/delete-account-form.scss"></style>
