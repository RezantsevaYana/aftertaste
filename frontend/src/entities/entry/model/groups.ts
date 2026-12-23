import type { Entry, EntryStatus } from '@/entities/entry/model/entry'
import { formatMonth } from '@/shared/lib/date'

export interface EntryGroup<T extends Entry> {
  key: string
  title: string
  entries: T[]
}

/**
 * Группы списка — одни и те же для своей и чужой коллекции.
 * Впечатления: по месяцам, свежие сверху, внутри месяца по дню просмотра (без дня — в конце).
 * Планы: «С датой» по ближайшей дате и «Когда захочется». Порядок при равенстве — как пришёл.
 * byRating — те же месяцы, но внутри месяца сначала высокие оценки, при равной — по дню.
 */
export function groupEntries<T extends Entry>(entries: T[], section?: EntryStatus, byRating = false): EntryGroup<T>[] {
  if (section === 'plan') return [
    { key: 'dated', title: 'С датой', entries: entries.filter(entry => entry.plannedDate).sort((a, b) => a.plannedDate!.localeCompare(b.plannedDate!)) },
    { key: 'undated', title: 'Когда захочется', entries: entries.filter(entry => !entry.plannedDate) },
  ].filter(group => group.entries.length)
  const result = new Map<string, T[]>()
  const sorted = [...entries].sort((a, b) =>
    (b.month ?? '').localeCompare(a.month ?? '')
    || (byRating ? (b.rating ?? 0) - (a.rating ?? 0) : 0)
    || Number(!a.date) - Number(!b.date)
    || (b.date ?? '').localeCompare(a.date ?? ''),
  )
  for (const entry of sorted) {
    const month = entry.month ?? ''
    const group = result.get(month) ?? []
    group.push(entry)
    result.set(month, group)
  }
  return Array.from(result, ([month, items]) => ({ key: month, title: formatMonth(month), entries: items }))
}
