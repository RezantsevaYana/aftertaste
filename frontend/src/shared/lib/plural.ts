/** Русское склонение по числу: pluralize(3, ['запись', 'записи', 'записей']) → «3 записи». */
export function pluralize(count: number, forms: [one: string, few: string, many: string]): string {
  const mod100 = Math.abs(count) % 100
  const mod10 = mod100 % 10
  const form = mod100 > 10 && mod100 < 20 ? forms[2] : mod10 === 1 ? forms[0] : mod10 >= 2 && mod10 <= 4 ? forms[1] : forms[2]
  return `${count} ${form}`
}
