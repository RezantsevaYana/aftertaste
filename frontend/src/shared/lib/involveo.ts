// Виджет обратной связи Involveo (https://involveo.ru).
// Скрипт сторонний и сразу собирает аналитику показов, поэтому не подключается в index.html:
// загружаем его только после нажатия «Обратная связь». Домены разрешены в CSP
// (deploy/security-headers.conf), описание для пользователей — в /legal/cookies.

declare global {
  interface Window {
    involveo?: { openPopup?: (id: 'backlog') => void }
  }
}

const SCRIPT_ID = 'involveo_widget'
const SCRIPT_URL = 'https://involveo.ru/widget.js'
// Публичный идентификатор проекта, не секрет: он виден в коде страницы.
const PROJECT_TOKEN = '11cc655a-0686-4f74-9845-cbe213056198'
const LOAD_TIMEOUT = 15_000

let loading: Promise<void> | null = null

/** Ждёт условие; `stop` прерывает ожидание раньше времени. */
function waitFor(ready: () => boolean) {
  let stop = () => {}
  const done = new Promise<void>((resolve, reject) => {
    const startedAt = Date.now()
    const timer = window.setInterval(() => {
      if (ready()) {
        window.clearInterval(timer)
        resolve()
      } else if (Date.now() - startedAt > LOAD_TIMEOUT) {
        stop()
      }
    }, 100)
    stop = () => {
      window.clearInterval(timer)
      reject(new Error('Виджет обратной связи не загрузился'))
    }
  })
  return { done, stop }
}

function loadWidget() {
  loading ??= (async () => {
    const script = document.createElement('script')
    script.id = SCRIPT_ID
    script.type = 'module'
    script.src = SCRIPT_URL
    script.dataset.token = PROJECT_TOKEN

    // widget.js сам догружает основной код, поэтому ждём не onload, а появления метода.
    const method = waitFor(() => !!window.involveo?.openPopup)
    script.onerror = method.stop
    document.body.append(script)
    try {
      await method.done
    } catch (error) {
      // Убираем скрипт, чтобы следующее нажатие попробовало загрузить его заново.
      script.remove()
      loading = null
      throw error
    }
  })()
  return loading
}

export async function openFeedback() {
  await loadWidget()
  window.involveo?.openPopup?.('backlog')
  // Окно появляется позже: виджет ещё запрашивает настройки проекта.
  await waitFor(() => !!document.querySelector('involveo-widget')?.shadowRoot).done
}
