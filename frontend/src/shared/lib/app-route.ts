// Адреса разделов приложения. Каталог по-прежнему живёт на главной; остальные разделы
// получили собственные пути, чтобы работали «Назад», обновление страницы и ссылки.
export type AppRoute =
  | { page: 'catalog'; section: 'done' | 'plan' }
  | { page: 'people'; personId: string }
  | { page: 'recommendations' }
  | { page: 'profile' }

const base = new URL(import.meta.env.BASE_URL, window.location.origin).pathname
const PERSON_ID = /^[0-9a-f-]{36}$/i

export function parseRoute(pathname: string): AppRoute | null {
  if (!pathname.startsWith(base)) return null
  const parts = pathname.slice(base.length).replace(/\/$/, '').split('/').filter(Boolean)
  const [first, second, ...rest] = parts
  if (rest.length) return null
  if (!first || first === 'index.html') return second ? null : { page: 'catalog', section: 'done' }
  if (first === 'plans' && !second) return { page: 'catalog', section: 'plan' }
  if (first === 'notifications' && !second) return { page: 'recommendations' }
  if (first === 'profile' && !second) return { page: 'profile' }
  if (first === 'people') {
    if (!second) return { page: 'people', personId: '' }
    if (PERSON_ID.test(second)) return { page: 'people', personId: second }
  }
  return null
}

export function routePath(route: AppRoute): string {
  if (route.page === 'catalog') return route.section === 'plan' ? `${base}plans` : base
  if (route.page === 'people') return route.personId ? `${base}people/${route.personId}` : `${base}people`
  if (route.page === 'recommendations') return `${base}notifications`
  return `${base}profile`
}
