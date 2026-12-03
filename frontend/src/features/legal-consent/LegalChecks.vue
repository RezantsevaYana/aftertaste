<template>
  <div class="legal-checks">
    <div
      v-for="item in checks"
      :key="item.key"
      class="legal-check"
      :class="{ 'legal-check--invalid': item.error }"
    >
      <label :for="item.id"
        ><input
          :id="item.id"
          type="checkbox"
          :checked="item.checked"
          :disabled="disabled"
          :aria-invalid="!!item.error"
          :aria-describedby="item.error ? `${item.id}-error` : undefined"
          @change="change(item.key, $event)"
        /><span
          >{{ item.label }}
          <a :href="item.url" target="_blank" rel="noopener">{{
            item.link
          }}</a></span
        ></label
      >
      <span
        v-if="item.error"
        :id="`${item.id}-error`"
        class="legal-check-error"
        role="alert"
        >{{ item.error }}</span
      >
    </div>
    <p>
      Как мы используем данные — в
      <a href="/legal/privacy" target="_blank" rel="noopener"
        >политике конфиденциальности</a
      >.
    </p>
  </div>
</template>
<script setup lang="ts">
import { computed, useId } from 'vue'
import type { LegalMetadata } from '@/api/legal'
const props = defineProps<{
  documents: LegalMetadata[]
  terms: boolean
  consent: boolean
  termsError?: string
  consentError?: string
  disabled?: boolean
}>()
const emit = defineEmits<{
  'update:terms': [value: boolean]
  'update:consent': [value: boolean]
}>()
const id = useId()
const checks = computed(() => [
  {
    key: 'terms',
    id: `${id}-terms`,
    checked: props.terms,
    error: props.termsError,
    label: 'Принимаю',
    link: 'условия использования',
    url:
      props.documents.find((document) => document.key === 'terms')?.url ??
      '/legal/terms',
  },
  {
    key: 'consent',
    id: `${id}-consent`,
    checked: props.consent,
    error: props.consentError,
    label: 'Даю',
    link: 'согласие на обработку персональных данных',
    url:
      props.documents.find((document) => document.key === 'consent')?.url ??
      '/legal/consent',
  },
])
function change(key: string, event: Event) {
  const checked = (event.target as HTMLInputElement).checked
  if (key === 'terms') emit('update:terms', checked)
  else emit('update:consent', checked)
}
</script>
<style scoped lang="scss" src="@/styles/ui/legal-checks.scss"></style>
