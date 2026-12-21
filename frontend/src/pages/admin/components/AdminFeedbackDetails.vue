<template>
  <BaseModal ref="modal" :title="title" @close="emit('close')">
    <div class="admin-feedback-details">
      <p v-if="loading" class="admin-feedback-meta" role="status">
        Загружаем сообщение…
      </p>
      <div v-else-if="error" role="alert">
        <p class="admin-feedback-error">{{ error }}</p>
        <BaseButton variant="secondary" @click="load"
          >Попробовать снова</BaseButton
        >
      </div>
      <template v-else-if="item">
        <p class="admin-feedback-meta">
          @{{ item.user.handle }} · {{ item.user.email }} · {{ dateLabel }}
        </p>
        <p class="admin-feedback-text">{{ item.text }}</p>
        <PhotoGallery
          v-if="item.photos.length"
          :photos="item.photos"
          label="Скриншот"
        />
      </template>
    </div>
    <template #actions
      ><div class="modal__actions">
        <BaseButton variant="secondary" @click="modal?.requestClose()"
          >Закрыть</BaseButton
        >
      </div></template
    >
  </BaseModal>
</template>
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { adminFeedbackItem } from '@/api/admin'
import { BaseButton, BaseModal, PhotoGallery } from '@/shared/ui'

const props = defineProps<{
  feedbackId: string
}>()
const emit = defineEmits<{
  close: []
}>()
const modal = ref<InstanceType<typeof BaseModal>>()
const item = ref<Awaited<ReturnType<typeof adminFeedbackItem>>>()
const loading = ref(true)
const error = ref('')
let controller: AbortController | undefined
const title = computed(() =>
  !item.value ? 'Сообщение' : item.value.kind === 'bug' ? 'Баг' : 'Идея',
)
const dateLabel = computed(() =>
  item.value ? new Date(item.value.createdAt).toLocaleString('ru-RU') : '',
)
async function load() {
  controller?.abort()
  const request = new AbortController()
  controller = request
  loading.value = true
  error.value = ''
  try {
    const result = await adminFeedbackItem(props.feedbackId, request.signal)
    if (!request.signal.aborted) item.value = result
  } catch (cause) {
    if (!request.signal.aborted)
      error.value =
        cause instanceof Error ? cause.message : 'Не удалось загрузить сообщение'
  } finally {
    if (!request.signal.aborted) loading.value = false
  }
}
onMounted(load)
onBeforeUnmount(() => controller?.abort())
</script>
<style scoped lang="scss" src="@/styles/admin/admin-feedback-details.scss"></style>
