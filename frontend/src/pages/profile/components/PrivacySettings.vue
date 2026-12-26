<template>
  <section class="account-settings" aria-labelledby="privacy-title" :aria-busy="preferences.saving">
    <div class="settings-heading"><h2 id="privacy-title">Приватность</h2><p>Твои правила для поиска, планов и рецензий.</p></div>
    <p class="settings-note">{{ preferences.settings.profilesOpen ? 'Сейчас демо-режим: названия, оценки, фото и открытые рецензии видят все пользователи, не только друзья.' : 'Названия записей и оценки доступны другим пользователям, фото — только друзьям.' }} Имена в «С кем» без аккаунта видны только тебе.</p>
    <div class="setting-row">
      <div><strong>{{ plansLabel }}</strong><p>Названия и запланированные даты.</p></div>
      <BaseSwitch :model-value="preferences.settings.plansVisible" :label="plansLabel" :disabled="preferences.saving" @update:model-value="setPlans" />
    </div>
    <div class="setting-row">
      <div><strong>Находить меня в поиске</strong><p>По имени и нику в разделе «Люди». Друзья и заявки останутся.</p></div>
      <BaseSwitch :model-value="preferences.settings.searchable" label="Находить меня в поиске" :disabled="preferences.saving" @update:model-value="setSearchable" />
    </div>
    <h3>Кому видны рецензии</h3>
    <p class="settings-note">Правило по умолчанию для каждой категории. В конкретной записи можно выбрать иначе. Название и оценка остаются видимыми всем пользователям.</p>
    <div v-for="category in preferences.enabledCategories" :key="category.key" class="setting-row setting-row--select">
      <strong>{{ category.name }}</strong>
      <BaseSelect :id="`privacy-${category.key}`" :model-value="category.reviewVisibility" :label="`Рецензии: ${category.name}`" :options="visibilityOptions" :disabled="preferences.saving" @update:model-value="setVisibility(category.key, $event)" />
    </div>
    <p v-if="!preferences.enabledCategories.length" class="settings-note">Включи категории в разделе «Мои категории», чтобы настроить их правила.</p>
    <p v-if="error" class="settings-error" role="alert">{{ error }}</p>
    <BaseToast v-if="saved" message="Настройки сохранены" @close="saved = false" />
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { CatalogCategory } from '@/entities/entry'
import { usePreferencesStore } from '@/stores/preferences'
import BaseSelect from '@/shared/ui/form/BaseSelect.vue'
import BaseSwitch from '@/shared/ui/form/BaseSwitch.vue'
import BaseToast from '@/shared/ui/feedback/BaseToast.vue'

const preferences = usePreferencesStore()
const error = ref('')
const saved = ref(false)
const visibilityOptions = computed(() => [{ value: 'private', label: 'Только мне' }, { value: 'friends', label: `Видны ${preferences.audience.dative}` }])
const plansLabel = computed(() => `${preferences.audience.who} могут видеть мои планы`)
async function save(action: () => Promise<void>) {
  error.value = ''; saved.value = false
  try { await action(); saved.value = true }
  catch (cause) { error.value = cause instanceof Error ? cause.message : 'Не удалось сохранить настройки' }
}
function setPlans(value: boolean) { void save(() => preferences.setPlansVisible(value)) }
function setSearchable(value: boolean) { void save(() => preferences.setSearchable(value)) }
function setVisibility(key: CatalogCategory, value: string | undefined) {
  if (value === 'private' || value === 'friends') void save(() => preferences.setReviewVisibility(key, value))
}
async function canLeave() { return !preferences.saving }
defineExpose({ canLeave })
</script>

<style scoped lang="scss" src="@/styles/auth/account-settings.scss"></style>
