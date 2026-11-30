<template>
  <IconButton :icon="copied ? 'lucide:check' : 'lucide:copy'" :label="copied ? 'Ссылка скопирована' : 'Скопировать ссылку'" size="dense" tone="neutral" tooltip :disabled="copying" @click="copy" />
  <span class="copy-entry-status" role="status">{{ copied ? 'Ссылка скопирована' : '' }}</span>
  <BaseToast v-if="error" :message="error" @close="error = ''" />
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { IconButton, BaseToast } from '@/shared/ui'
import { copyEntryLink } from '@/shared/lib/entry-link'

const props = defineProps<{
  entryId: string
}>()
const copied = ref(false)
const copying = ref(false)
const error = ref('')
let resetTimer: ReturnType<typeof setTimeout> | undefined
let active = true
async function copy() {
  if (copying.value) return
  copying.value = true
  error.value = ''
  const result = await copyEntryLink(props.entryId)
  if (!active) return
  copying.value = false
  clearTimeout(resetTimer)
  copied.value = result.copied
  if (result.copied) resetTimer = setTimeout(() => { copied.value = false }, 2200)
  else error.value = result.message
}
onBeforeUnmount(() => { active = false; clearTimeout(resetTimer) })
</script>

<style scoped lang="scss" src="@/styles/ui/copy-entry-link-button.scss"></style>
