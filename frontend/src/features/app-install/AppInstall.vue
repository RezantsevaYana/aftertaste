<template>
  <Teleport to="body">
    <aside v-if="enabled && pwa.offerVisible" class="install-offer" aria-label="Установка Aftertaste">
      <div class="install-offer__heading">
        <img src="/brand/vinyl-mark-drawn-v2.svg" width="28" height="28" alt="" />
        <h2>Aftertaste как приложение</h2>
      </div>
      <IconButton class="install-offer__close" icon="lucide:x" label="Больше не показывать предложение установки" size="compact" :tooltip="false" @click="pwa.dismiss" />
      <p>{{ offerDescription }}</p>
      <div class="install-offer__actions">
        <BaseButton size="dense" @click="pwa.openGuide">Как установить</BaseButton>
        <BaseButton size="dense" variant="text" @click="pwa.dismiss">Не сейчас</BaseButton>
      </div>
    </aside>
  </Teleport>
  <BaseModal v-if="pwa.guideOpen && pwa.available" ref="modal" title="Установить Aftertaste" compact @close="pwa.guideOpen = false">
    <div class="install-guide">
      <p class="install-guide__intro">{{ description }}</p>
      <SegmentedControl v-if="pwa.device.mobile" v-model="platform" class="install-guide__platforms" label="Телефон для установки" :options="platformOptions" />
      <p :key="`browser-${platform}`" class="install-guide__browser">{{ browser }}</p>
      <ol :key="`steps-${platform}`" class="install-guide__steps">
        <li v-for="step in steps" :key="step">{{ step }}</li>
      </ol>
      <p v-if="pwa.device.mobile" class="install-guide__note">{{ mobileNote }}</p>
      <p v-else-if="!pwa.device.macSafari" class="install-guide__note">Если значка нет, проверь меню браузера: «Трансляция, сохранение и отправка» → «Установить страницу как приложение». В других браузерах название пункта может отличаться.</p>
      <p v-if="pwa.error" class="install-guide__error" role="alert">{{ pwa.error }}</p>
    </div>
    <template #actions>
      <div class="install-guide-actions"><div class="modal__actions">
        <BaseButton v-if="pwa.prompt && platform !== 'ios'" :loading="pwa.installing" loading-label="Открываем…" @click="pwa.install">Установить приложение</BaseButton>
        <BaseButton :variant="pwa.prompt && platform !== 'ios' ? 'secondary' : 'primary'" :disabled="pwa.installing" @click="modal?.requestClose()">Понятно</BaseButton>
      </div></div>
    </template>
  </BaseModal>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { usePwaStore } from '@/stores/pwa'
import type { InstallPlatform } from '@/shared/lib/pwa'
import BaseModal from '@/shared/ui/modals/BaseModal.vue'
import BaseButton from '@/shared/ui/buttons/BaseButton.vue'
import IconButton from '@/shared/ui/buttons/IconButton.vue'
import SegmentedControl from '@/shared/ui/form/SegmentedControl.vue'

defineProps<{
  enabled: boolean
}>()
const pwa = usePwaStore()
const modal = ref<InstanceType<typeof BaseModal>>()
const platformOptions: { value: InstallPlatform; label: string }[] = [{ value: 'ios', label: 'iPhone' }, { value: 'android', label: 'Android' }]
const platform = ref<InstallPlatform>(pwa.device.platform)
watch(() => pwa.guideOpen, open => { if (open) platform.value = pwa.device.platform })
const offerDescription = computed(() => pwa.device.mobile
  ? 'Добавь на главный экран — открывай одним касанием.'
  : 'Установи Aftertaste — открывай коллекцию в отдельном окне.')
const description = computed(() => pwa.device.mobile
  ? 'Открывай коллекцию с главного экрана.'
  : 'Запускай коллекцию в отдельном окне.')
const browser = computed(() => {
  if (platform.value === 'ios') return 'Чтобы добавить сайт на iPhone или iPad:'
  if (platform.value === 'android') return 'В Chrome на Android:'
  return pwa.device.macSafari ? 'В Safari на Mac:' : 'В Chrome на компьютере:'
})
const steps = computed(() => {
  if (platform.value === 'ios') return [
    'Нажми кнопку «Поделиться» в браузере.',
    'Выбери «На экран „Домой“».',
    'Подтверди кнопкой «Добавить» в правом верхнем углу.',
  ]
  if (platform.value === 'android') return [
    'Открой меню ⋮ в браузере.',
    'Выбери «Добавить на главный экран» → «Установить». Название пункта может отличаться.',
    'Подтверди установку. Готово!',
  ]
  return pwa.device.macSafari ? [
    'В меню «Файл» выбери «Добавить в Dock».',
    'Подтверди название кнопкой «Добавить».',
    'Открывай Aftertaste из Dock.',
  ] : [
    'Открой сайт в Chrome.',
    'Нажми значок установки справа в адресной строке, если он доступен.',
    'Нажми «Установить» в окне браузера.',
  ]
})
const mobileNote = computed(() => pwa.device.embedded
  ? 'Открой сайт во внешнем браузере через меню этого приложения.'
  : 'Из Telegram и других приложений сначала открой сайт в браузере.')
</script>

<style scoped lang="scss" src="@/styles/ui/app-install.scss"></style>
