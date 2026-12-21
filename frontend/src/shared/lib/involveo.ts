// Виджет обратной связи Involveo (https://involveo.ru).
// Скрипт сторонний и сразу собирает аналитику показов, поэтому не подключается в index.html:
// загружаем его только после нажатия «Обратная связь». Домены разрешены в CSP
// (deploy/security-headers.conf), описание для пользователей — в /legal/cookies.

declare global {
  interface Window {
    involveo?: { openPopup?: (id: 'backlog') => void }
    __involveoWidgetLoaderInitialized?: boolean
    __involveoWidgetRuntimeState?: unknown
  }
}

const SCRIPT_ID = 'involveo_widget'
const SCRIPT_URL = 'https://involveo.ru/widget.js'
// Публичный идентификатор проекта, не секрет: он виден в коде страницы.
const PROJECT_TOKEN = '11cc655a-0686-4f74-9845-cbe213056198'
const LOAD_TIMEOUT = 15_000
// Первый файл весит 3 КБ: если он не пришёл за это время, сервис не отвечает и ждать дальше незачем.
const CONNECT_TIMEOUT = 6_000
// Части виджета, нужные для окна идей (ключи его manifest.json).
const POPUP_ENTRIES = ['src/main.tsx', 'PopupLauncher.tsx', 'PopupWidget.tsx', 'GeneralPopup.tsx']

type Manifest = Record<string, { file: string; imports?: string[] }>

let loading: Promise<void> | null = null
let attempt = 0
let styledRoot: ShadowRoot | null = null

const widgetRoot = () => document.querySelector('involveo-widget')?.shadowRoot ?? null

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

/**
 * Сам виджет узнаёт о своих файлах по цепочке и скачивает их один за другим.
 * Запрашиваем их сразу все: modulepreload только скачивает код и не запускает его.
 * Это ускорение, а не условие: при ошибке виджет загрузится обычным путём.
 */
async function preloadWidgetFiles() {
  const response = await fetch(new URL('/manifest.json', SCRIPT_URL))
  if (!response.ok) return
  const manifest = (await response.json()) as Manifest
  const files = new Set<string>()
  const collect = (key: string) => {
    const chunk = manifest[key]
    if (!chunk?.file.endsWith('.js') || files.has(chunk.file)) return
    files.add(chunk.file)
    chunk.imports?.forEach(collect)
  }
  for (const entry of POPUP_ENTRIES) {
    const key = Object.keys(manifest).find((name) => name === entry || name.endsWith(`/${entry}`))
    if (key) collect(key)
  }
  for (const file of files) {
    const link = document.createElement('link')
    link.rel = 'modulepreload'
    // Не задерживаем собственные запросы виджета: одновременно к домену идёт не больше шести.
    link.fetchPriority = 'low'
    link.href = new URL(`/widget-assets/${file}`, SCRIPT_URL).href
    document.head.append(link)
  }
}

/** После закрытия окна виджет рисует свою плавающую кнопку внутри shadow DOM: стили сайта туда не доходят. */
function hideFloatingButton(root: ShadowRoot) {
  const style = document.createElement('style')
  style.textContent = '.general-button__container { display: none !important; }'
  root.append(style)
}

/** Стирает следы неудачной загрузки: иначе widget.js считает себя запущенным и повтор ничего не делает. */
function resetLoader(script: HTMLScriptElement) {
  script.remove()
  document.querySelectorAll(`script[data-involveo], link[rel="modulepreload"][href^="${new URL(SCRIPT_URL).origin}"]`).forEach((element) => element.remove())
  delete window.__involveoWidgetLoaderInitialized
  delete window.__involveoWidgetRuntimeState
}

function loadWidget() {
  loading ??= (async () => {
    const script = document.createElement('script')
    script.id = SCRIPT_ID
    script.type = 'module'
    // Браузер может запомнить неудачу модуля по адресу, поэтому у повтора адрес свой.
    script.src = attempt ? `${SCRIPT_URL}?retry=${attempt}` : SCRIPT_URL
    attempt++
    script.dataset.token = PROJECT_TOKEN

    // widget.js сам догружает основной код, поэтому ждём не onload, а появления метода.
    const method = waitFor(() => !!window.involveo?.openPopup)
    const connectTimer = window.setTimeout(method.stop, CONNECT_TIMEOUT)
    script.onload = () => window.clearTimeout(connectTimer)
    script.onerror = method.stop
    document.body.append(script)
    preloadWidgetFiles().catch(() => {})
    try {
      await method.done
    } catch (error) {
      // Следующее нажатие попробует загрузить виджет заново.
      resetLoader(script)
      loading = null
      throw error
    } finally {
      window.clearTimeout(connectTimer)
    }
  })()
  return loading
}

export async function openFeedback() {
  await loadWidget()
  window.involveo?.openPopup?.('backlog')
  // Окно появляется позже: виджет ещё запрашивает настройки проекта.
  await waitFor(() => !!widgetRoot()).done
  const root = widgetRoot()
  if (root && root !== styledRoot) {
    hideFloatingButton(root)
    styledRoot = root
  }
}
