<template>
  <div class="field field--floating" :class="{ 'field--filled': !!names }">
    <div class="field__control">
      <button :id="id" type="button" class="select-trigger companions-trigger" aria-haspopup="dialog" :aria-label="names ? `С кем: ${names}` : 'С кем'" @click="open = true">
        <span>{{ names }}</span>
        <BaseIcon icon="lucide:users-round" />
      </button>
      <label class="field__label" :for="id">С кем</label>
      <span v-if="!names" class="field__optional" aria-hidden="true">необязательно</span>
    </div>
  </div>
  <EntryCompanionsModal v-if="open" :companions="companions" :plan="plan" @close="open = false" @saved="companions = $event" />
</template>

<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import type { Companion } from '@/api/social'
import { BaseIcon } from '@/shared/ui'
import EntryCompanionsModal from './EntryCompanionsModal.vue'

// Поле формы: только собирает список, сохраняет его форма вместе с записью.
defineProps<{ plan: boolean }>()
const companions = defineModel<Companion[]>({ required: true })
const open = ref(false)
const id = useId()
const names = computed(() => companions.value.map(person => person.name).join(', '))
</script>

<style scoped lang="scss" src="@/styles/social/companions-field.scss"></style>
