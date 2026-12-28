<template>
  <BaseModal ref="modal" :title="title" compact @close="emit('close')">
    <p class="confirmation-message" role="alert">{{ message }}</p>
    <template #actions>
      <div class="modal__actions">
        <BaseButton @click="modal?.requestClose()">Понятно</BaseButton>
      </div>
    </template>
  </BaseModal>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import BaseModal from './BaseModal.vue'
import BaseButton from '../buttons/BaseButton.vue'

withDefaults(defineProps<{ title?: string; message: string }>(), { title: 'Что-то пошло не так' })
const emit = defineEmits<{ close: [] }>()
const modal = ref<InstanceType<typeof BaseModal>>()
</script>

<style scoped lang="scss" src="@/styles/ui/confirmation-modal.scss"></style>
