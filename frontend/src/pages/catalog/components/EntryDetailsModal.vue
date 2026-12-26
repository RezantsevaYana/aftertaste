<template>
  <EntryDetails
    ref="modal"
    :entry="entry"
    own
    :before-close="() => !savingVisibility"
    @close="emit('close')"
    @person="emit('person', $event)"
  >
    <template #header-actions>
      <span class="detail-desktop-actions">
        <CopyEntryLinkButton :entry-id="entry.id" />
        <IconButton icon="lucide:trash" label="Удалить запись" tone="danger" tooltip :disabled="savingVisibility" @click="emit('requestDelete')" />
      </span>
      <BaseDropdown class="detail-more-menu" label="Ещё: ссылка и удаление" :disabled="savingVisibility">
        <template #trigger><BaseIcon icon="lucide:ellipsis" /></template>
        <template #default="{ close }">
          <button type="button" @click="close(); copyLink()"><BaseIcon icon="lucide:copy" />Скопировать ссылку</button>
          <button type="button" class="detail-menu-danger" @click="close(); emit('requestDelete')"><BaseIcon icon="lucide:trash" />Удалить запись</button>
        </template>
      </BaseDropdown>
    </template>
    <template #empty-review>
      <button type="button" class="detail-write" @click="modal?.finish(() => emit('edit'))">
        <BaseIcon icon="lucide:pen-line" />{{ isPlan ? 'Добавить заметку' : 'Написать пару строк' }}
      </button>
    </template>

    <template #rows>
      <li>
        <button type="button" class="detail-row" @click="companionsOpen = true">
          <BaseIcon icon="lucide:users-round" />
          <span class="detail-row-label">С кем</span>
          <span class="detail-row-value" :class="{ 'detail-row-value--add': !companionNames }">{{ companionNames || 'Добавить' }}</span>
          <BaseIcon class="detail-row-chevron" icon="lucide:chevron-right" />
        </button>
      </li>
      <li v-if="!isPlan && entry.review">
        <BaseDropdown class="detail-visibility" :label="`Рецензию видят: ${visibilityName}`" :disabled="savingVisibility">
          <template #trigger>
            <span class="detail-row">
              <BaseIcon icon="lucide:eye" />
              <span class="detail-row-label">Рецензию видят</span>
              <span class="detail-row-value">{{ visibilityName }}</span>
              <BaseIcon class="detail-row-chevron" icon="lucide:chevron-down" />
            </span>
          </template>
          <template #default="{ close }">
            <div class="detail-visibility-menu" role="group" aria-label="Кто видит рецензию">
              <button
                v-for="option in visibilityOptions"
                :key="option.value"
                type="button"
                :aria-pressed="option.value === currentVisibility.value"
                :aria-current="option.value === currentVisibility.value ? 'true' : undefined"
                @click="close(); changeVisibility(option.value)"
              >
                <BaseIcon icon="lucide:check" :class="{ 'is-placeholder': option.value !== currentVisibility.value }" />{{ option.label }}
              </button>
            </div>
          </template>
        </BaseDropdown>
      </li>
    </template>

    <template #actions>
    <div class="modal__actions detail-actions">
      <BaseButton v-if="!isPlan" variant="secondary" @click="recommendOpen = true">Порекомендовать</BaseButton>
      <span v-else />
      <div class="detail-actions-main">
        <BaseButton :variant="isPlan ? 'secondary' : 'primary'" @click="modal?.finish(() => emit('edit'))">{{ isPlan ? 'Изменить' : 'Редактировать' }}</BaseButton>
        <BaseButton v-if="isPlan" @click="modal?.finish(() => emit('complete', entry))">Завершить и оценить</BaseButton>
      </div>
    </div>
    </template></EntryDetails
  >
  <RecommendEntryModal v-if="recommendOpen" ref="recommendModal" :entry="entry" @close="recommendOpen = false" @sent="sent = $event" />
  <EntryCompanionsModal v-if="companionsOpen" ref="companionsModal" :entry-id="entry.id" :companions="entry.companions ?? []" :plan="isPlan" @close="companionsOpen = false" @saved="companionsSaved" />
  <BaseToast v-if="sent" :message="sent > 1 ? `Совет отправлен · друзей: ${sent}` : 'Совет отправлен'" @close="sent = 0" />
  <BaseToast v-if="linkMessage" :message="linkMessage" @close="linkMessage = ''" />
</template>

<script setup lang="ts">
import RecommendEntryModal from '@/pages/catalog/components/RecommendEntryModal.vue'
import { EntryCompanionsModal } from '@/features/entry-companions'
import type { Companion } from '@/api/social'
import { BaseToast } from '@/shared/ui'
import { computed, ref } from 'vue'
import type { Entry } from '@/entities/entry'
import { getCatalogCategory, isPlannedEntry, EntryDetails } from '@/entities/entry'
import { BaseButton, BaseDropdown, BaseIcon, IconButton } from '@/shared/ui'
import { usePreferencesStore } from '@/stores/preferences'
import { CopyEntryLinkButton } from '@/features/entry-sharing'
import { copyEntryLink } from '@/shared/lib/entry-link'
const modal = ref<InstanceType<typeof EntryDetails>>()
const recommendOpen = ref(false), companionsOpen = ref(false), sent = ref(0)
const linkMessage = ref('')
async function copyLink() {
  linkMessage.value = (await copyEntryLink(props.entry.id)).message
}
const recommendModal = ref<InstanceType<typeof RecommendEntryModal>>()
const companionsModal = ref<InstanceType<typeof EntryCompanionsModal>>()
function companionsSaved(companions: Companion[]) { emit('companions', props.entry.id, companions) }
async function canLeave() { return (await recommendModal.value?.canLeave() ?? true) && (await companionsModal.value?.canLeave() ?? true) }
defineExpose({ canLeave })
const props = defineProps<{
  entry: Entry
  savingVisibility?: boolean
}>()
const isPlan = computed(() => isPlannedEntry(props.entry))
const emit = defineEmits<{
  close: []
  visibility: [value: 'inherit' | 'private' | 'friends']
  edit: []
  complete: [entry: Entry]
  companions: [entryId: string, companions: Companion[]]
  requestDelete: []
  /** Профиль человека из строки «Из коллекции / По совету / Вместе с». */
  person: [id: string]
}>()

const preferences = usePreferencesStore()
const categoryVisibility = computed(() =>
  preferences.reviewVisibility(getCatalogCategory(props.entry.type, props.entry.customCategoryId)) === 'private' ? 'только я' : preferences.audience.short)
const visibilityOptions = computed(() => [
  { value: 'inherit', label: `Как в категории: ${categoryVisibility.value}`, name: categoryVisibility.value },
  { value: 'private', label: 'Только я', name: 'только я' },
  { value: 'friends', label: preferences.audience.label, name: preferences.audience.short },
])
const currentVisibility = computed(() =>
  visibilityOptions.value.find(option => option.value === (props.entry.reviewVisibility ?? 'inherit')) ?? visibilityOptions.value[0]!,
)
const visibilityName = computed(() => {
  const name = currentVisibility.value.name
  return name[0]!.toUpperCase() + name.slice(1)
})
function changeVisibility(value: string | undefined) {
  if (value === 'inherit' || value === 'private' || value === 'friends') emit('visibility', value)
}
const companionNames = computed(() => (props.entry.companions ?? []).map(person => person.name).join(', '))
</script>

<style scoped lang="scss" src="@/styles/catalog/entry-details-modal.scss"></style>
