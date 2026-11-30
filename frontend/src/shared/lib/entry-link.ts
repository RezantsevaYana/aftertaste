export function entryLink(id: string): string {
  const url = new URL(window.location.pathname, window.location.origin)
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
