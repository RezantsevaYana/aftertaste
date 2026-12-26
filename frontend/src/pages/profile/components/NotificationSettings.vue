<template>
  <section class="account-settings" aria-labelledby="notifications-title" :aria-busy="busy">
    <div class="settings-heading"><h2 id="notifications-title">Уведомления</h2><p>Пуши на телефон или компьютер о советах, отметках «С кем» и друзьях.</p></div>
    <p v-if="loading" class="settings-note" role="status">Проверяем уведомления…</p>
    <template v-else>
      <p v-if="note" class="settings-note">{{ note }}</p>
      <div class="setting-row">
        <div><strong>Уведомления на этом устройстве</strong><p>{{ deviceHint }}</p></div>
        <BaseSwitch :model-value="subscribed" label="Уведомления на этом устройстве" :disabled="busy || !canToggle" @update:model-value="toggleDevice" />
      </div>
      <h3>О чём присылать</h3>
      <p class="settings-note">Для всех устройств, где уведомления включены. Внутри приложения раздел «Уведомления» показывает всё, как раньше.</p>
      <div v-for="item in kinds" :key="item.key" class="setting-row">
        <div><strong>{{ item.label }}</strong><p>{{ item.hint }}</p></div>
        <BaseSwitch :model-value="preferences[item.key]" :label="item.label" :disabled="busy || !settings" @update:model-value="setKind(item.key, $event)" />
      </div>
    </template>
    <p v-if="error" class="settings-error" role="alert">{{ error }}</p>
    <BaseToast v-if="toast" :message="toast" @close="toast = ''" />
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import {
  checkPushSubscription,
  deletePushSubscription,
  loadPushSettings,
  savePushPreferences,
  savePushSubscription,
  type PushPreferences,
  type PushSettings,
} from '@/api/push'
import { usePwaStore } from '@/stores/pwa'
import {
  currentPushSubscription,
  detectPushSupport,
  notificationPermission,
  subscribePush,
  unsubscribePush,
  type PushSupport,
} from '@/shared/lib/push'
import BaseSwitch from '@/shared/ui/form/BaseSwitch.vue'
import BaseToast from '@/shared/ui/feedback/BaseToast.vue'

const pwa = usePwaStore()
const loading = ref(true), busy = ref(false), error = ref(''), toast = ref('')
const settings = ref<PushSettings>()
const support = ref<PushSupport>('unsupported')
const permission = ref<NotificationPermission>('default')
/** Это устройство подписано и подписка принадлежит этому аккаунту. */
const subscribed = ref(false)
const preferences = reactive<PushPreferences>({ advice: true, companions: true, friends: true })
const kinds = [
  { key: 'advice', label: 'Советы', hint: 'Новый совет и ответ на твой: в планах, уже знакомо, теперь во впечатлениях.' },
  { key: 'companions', label: '«С кем»', hint: 'Приглашение пойти вместе или добавить совместное впечатление и ответ на твоё.' },
  { key: 'friends', label: 'Друзья', hint: 'Заявка в друзья и принятая заявка.' },
] as const

const canToggle = computed(() => support.value === 'supported' && !!settings.value?.publicKey && (subscribed.value || permission.value !== 'denied'))
const note = computed(() => {
  if (!settings.value?.publicKey) return 'Пуши пока не настроены на сервере. Уведомления внутри приложения работают как обычно.'
  if (support.value === 'ios-install') return 'На iPhone и iPad уведомления приходят только приложению, установленному на экран «Домой» (iOS 16.4 и новее). Установи Aftertaste и открой его с экрана «Домой».'
  if (support.value === 'insecure') return 'Уведомления работают только по защищённому адресу (https).'
  if (support.value === 'no-worker') return 'Уведомления доступны в собранном приложении: в режиме разработки service worker не запускается.'
  if (support.value === 'unsupported') return 'Этот браузер не поддерживает пуш-уведомления.'
  if (permission.value === 'denied' && !subscribed.value) return 'Уведомления запрещены в настройках браузера для этого сайта. Разреши их там — и включи здесь.'
  return ''
})
const deviceHint = computed(() => subscribed.value
  ? 'Включены. Выключи, чтобы этот браузер больше ничего не присылал.'
  : 'Браузер спросит разрешение. Выключить можно здесь в любой момент.')

async function load() {
  loading.value = true
  error.value = ''
  try {
    const [loaded, detected] = await Promise.all([loadPushSettings(), detectPushSupport(pwa.device.platform === 'ios', pwa.standalone)])
    settings.value = loaded
    Object.assign(preferences, loaded.preferences)
    support.value = detected
    permission.value = notificationPermission()
    const subscription = detected === 'supported' ? await currentPushSubscription() : null
    // Подписка браузера может остаться от другого аккаунта: включено только то, что записано за мной.
    subscribed.value = subscription ? (await checkPushSubscription(subscription.endpoint)).subscribed : false
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Не удалось загрузить настройки уведомлений'
  } finally {
    loading.value = false
  }
}

async function toggleDevice(value: boolean) {
  if (busy.value || !settings.value?.publicKey) return
  busy.value = true
  error.value = ''
  try {
    if (value) {
      const subscription = await subscribePush(settings.value.publicKey)
      permission.value = notificationPermission()
      if (!subscription) {
        error.value = permission.value === 'denied'
          ? 'Браузер запретил уведомления. Разреши их в настройках сайта и попробуй снова.'
          : 'Без разрешения браузера уведомления не придут.'
        return
      }
      await savePushSubscription(subscription.toJSON())
      subscribed.value = true
      toast.value = 'Уведомления включены'
    } else {
      const endpoint = await unsubscribePush()
      if (endpoint) await deletePushSubscription(endpoint)
      subscribed.value = false
      toast.value = 'Уведомления на этом устройстве выключены'
    }
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Не удалось изменить уведомления'
  } finally {
    busy.value = false
  }
}

async function setKind(key: keyof PushPreferences, value: boolean) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  const previous = preferences[key]
  preferences[key] = value
  try {
    Object.assign(preferences, await savePushPreferences({ [key]: value }))
    toast.value = 'Настройки сохранены'
  } catch (cause) {
    preferences[key] = previous
    error.value = cause instanceof Error ? cause.message : 'Не удалось сохранить настройки'
  } finally {
    busy.value = false
  }
}

onMounted(load)
defineExpose({ canLeave: async () => !busy.value })
</script>

<style scoped lang="scss" src="@/styles/auth/account-settings.scss"></style>
