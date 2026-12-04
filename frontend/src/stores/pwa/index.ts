import { computed, ref, shallowRef } from 'vue'
import { defineStore } from 'pinia'
import { detectInstallDevice } from '@/shared/lib/pwa'

interface InstallPrompt extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

declare global {
  interface Window {
    aftertastePwa?: { prompt: InstallPrompt | null; installed: boolean }
  }
}

const dismissalKey = 'aftertaste:install-dismissed'

export const usePwaStore = defineStore('pwa', () => {
  const device = detectInstallDevice(navigator)
  const standalone = ref(false)
  const installed = ref(false)
  const dismissed = ref(false)
  const guideOpen = ref(false)
  const installing = ref(false)
  const error = ref('')
  const prompt = shallowRef<InstallPrompt | null>(null)
  const available = computed(() => !standalone.value && !installed.value)
  const offerVisible = computed(() => available.value && !dismissed.value && !guideOpen.value)
  let initialized = false

  function syncDisplayMode() {
    const iosNavigator = navigator as Navigator & { standalone?: boolean }
    standalone.value = iosNavigator.standalone === true || ['standalone', 'fullscreen', 'minimal-ui', 'window-controls-overlay']
      .some(mode => matchMedia(`(display-mode: ${mode})`).matches)
    if (!available.value) guideOpen.value = false
  }
  function readDismissal() {
    try { dismissed.value = localStorage.getItem(dismissalKey) === '1' } catch { /* Keep the in-memory choice. */ }
  }
  function dismiss() {
    dismissed.value = true
    try { localStorage.setItem(dismissalKey, '1') } catch { /* Private mode still dismisses for this visit. */ }
  }
  function openGuide() {
    if (!available.value) return
    dismiss()
    error.value = ''
    guideOpen.value = true
  }
  function markInstalled() {
    installed.value = true
    prompt.value = null
    guideOpen.value = false
    dismiss()
  }
  async function install() {
    if (!prompt.value || installing.value) return
    const event = prompt.value
    if (window.aftertastePwa) window.aftertastePwa.prompt = null
    prompt.value = null
    installing.value = true
    error.value = ''
    try {
      await event.prompt()
      const choice = await event.userChoice
      if (choice.outcome === 'accepted') markInstalled()
    } catch {
      error.value = 'Не удалось открыть установку. Попробуй через меню браузера по инструкции выше.'
    } finally { installing.value = false }
  }
  function initialize() {
    if (initialized) return
    initialized = true
    syncDisplayMode()
    readDismissal()
    prompt.value = window.aftertastePwa?.prompt ?? null
    if (window.aftertastePwa?.installed) markInstalled()
    // Retain subsequent events across screens.
    window.addEventListener('beforeinstallprompt', event => {
      event.preventDefault()
      prompt.value = event as InstallPrompt
    })
    window.addEventListener('appinstalled', markInstalled)
    for (const mode of ['standalone', 'fullscreen', 'minimal-ui', 'window-controls-overlay']) {
      matchMedia(`(display-mode: ${mode})`).addEventListener('change', syncDisplayMode)
    }
    window.addEventListener('storage', event => {
      if (event.key === dismissalKey || event.key === null) readDismissal()
    })
  }

  return { device, standalone, available, offerVisible, guideOpen, installing, error, prompt, initialize, dismiss, openGuide, install }
})
