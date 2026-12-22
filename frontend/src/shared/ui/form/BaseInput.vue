<template>
  <div class="field field--floating" :class="{ 'field--validated': error !== undefined, 'field--invalid': error, 'field--filled': hasValue }">
    <div class="field__control">
      <input
        :id="id"
        ref="input"
        v-model="model"
        v-bind="$attrs"
        :type="inputType"
        :aria-invalid="!!error"
        :aria-describedby="describedBy"
      />
      <IconButton
        v-if="type === 'password'"
        class="password-toggle"
        :icon="passwordVisible ? 'lucide:eye-off' : 'lucide:eye'"
        :label="passwordVisible ? 'Скрыть пароль' : 'Показать пароль'"
        :aria-controls="id"
        :aria-pressed="passwordVisible"
        :disabled="$attrs.disabled"
        @click="togglePassword"
      />
      <IconButton
        v-if="showClear"
        class="input-clear"
        icon="lucide:x"
        :label="clearLabel"
        @click="clear"
      />
      <label class="field__label" :for="id">{{ label }}</label>
      <span v-if="optional" :id="`${id}-optional`" class="field__optional">необязательно</span>
      <small v-if="error" :id="`${id}-error`" class="field__error" role="alert">{{ error }}</small>
    </div>
    <span v-if="error !== undefined" class="field__error-space" aria-hidden="true">{{ error || ' ' }}</span>
    <small v-if="hint && !error" :id="`${id}-hint`">{{ hint }}</small>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, useAttrs } from 'vue'
import IconButton from '@/shared/ui/buttons/IconButton.vue'

defineOptions({ inheritAttrs: false })
const props = defineProps<{
  error?: string
  label: string
  id: string
  hint?: string
  type?: string
  /** Тихая пометка «необязательно» справа в пустом поле; подпись не меняется. */
  optional?: boolean
}>()
const model = defineModel<string | number>()
const attrs = useAttrs()
const input = ref<HTMLInputElement>()
const passwordVisible = ref(false)
const inputType = computed(() => props.type === 'password' && passwordVisible.value ? 'text' : props.type ?? 'text')
const showClear = computed(() => props.type === 'search' && hasValue.value && !attrs.disabled && !attrs.readonly)
function togglePassword() {
  passwordVisible.value = !passwordVisible.value
}
const clearLabel = computed(() => `Очистить ${props.label.toLowerCase()}`)
function clear() {
  model.value = ''
  input.value?.focus()
}
const hasValue = computed(() => model.value !== undefined && model.value !== null && model.value !== '')
const describedBy = computed(() => [props.error ? `${props.id}-error` : '', props.hint && !props.error ? `${props.id}-hint` : '', props.optional ? `${props.id}-optional` : ''].filter(Boolean).join(' ') || undefined)
</script>

<style scoped lang="scss" src="@/styles/ui/base-input.scss"></style>
