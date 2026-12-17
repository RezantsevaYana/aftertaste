export function entryLink(id: string): string {
  // Ссылка на запись всегда ведёт на главную: запись открывается поверх коллекции.
  const url = new URL(import.meta.env.BASE_URL, window.location.origin)
  url.searchParams.set('entry', id)
  return url.toString()
}

export function clearEntryLink() {
  const url = new URL(window.location.href)
  url.searchParams.delete('entry')
  window.history.replaceState(null, '', url.pathname + url.search + url.hash)
}

// Clipboard API нет на http-адресе в домашней сети — там копируем через выделение.
async function copyText(text: string) {
  if (navigator.clipboard) return navigator.clipboard.writeText(text)
  const area = document.createElement('textarea')
  area.value = text
  area.readOnly = true
  area.style.cssText = 'position:fixed;top:0;left:0;opacity:0'
  // Внутри открытого окна: всё за пределами модального dialog недоступно для фокуса.
  const dialogs = document.querySelectorAll<HTMLElement>('dialog[open]')
  const parent = dialogs[dialogs.length - 1] ?? document.body
  const focused = document.activeElement as HTMLElement | null
  parent.append(area)
  area.select()
  const copied = document.execCommand('copy')
  area.remove()
  focused?.focus({ preventScroll: true })
  if (!copied) throw new Error('copy failed')
}

export async function copyEntryLink(id: string): Promise<{ copied: boolean; message: string }> {
  try {
    await copyText(entryLink(id))
    return { copied: true, message: 'Ссылка скопирована' }
  } catch {
    return { copied: false, message: 'Не удалось скопировать ссылку. Разреши доступ к буферу обмена и попробуй снова.' }
  }
}
