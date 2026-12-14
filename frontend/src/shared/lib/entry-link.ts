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

export async function copyEntryLink(id: string): Promise<{ copied: boolean; message: string }> {
  try {
    await navigator.clipboard.writeText(entryLink(id))
    return { copied: true, message: 'Ссылка скопирована' }
  } catch {
    return { copied: false, message: 'Не удалось скопировать ссылку. Разреши доступ к буферу обмена и попробуй снова.' }
  }
}
