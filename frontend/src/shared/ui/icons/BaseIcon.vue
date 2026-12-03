<template>
  <Icon
    :icon="resolvedIcon"
    class="base-icon"
    :role="label ? 'img' : undefined"
    :aria-label="label || undefined"
    :aria-hidden="label ? undefined : true"
    focusable="false"
  />
</template>

<script setup lang="ts">
import { Icon } from '@iconify/vue/offline'
import { computed } from 'vue'
import { localIcons } from '@/shared/ui/icons/local-icons'
import { getAccountIcon } from '@/shared/ui/icons/account-icons'

const props = defineProps<{
  icon: string
  label?: string
}>()
const resolvedIcon = computed(() => getAccountIcon(props.icon) ?? localIcons[props.icon as keyof typeof localIcons] ?? localIcons['lucide:circle-help'])
</script>

<style scoped lang="scss" src="@/styles/ui/base-icon.scss"></style>
