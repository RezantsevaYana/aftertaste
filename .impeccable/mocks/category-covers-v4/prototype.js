const styles = [
  { id: 'gouache', short: 'Гуашь', name: 'Живая гуашь', file: 'assets/gouache-v1.png' },
  { id: 'poster', short: 'Плакат', name: 'Цветной плакат', file: 'assets/poster-v1.png' },
  { id: 'sketch', short: 'Рисунок', name: 'Свободный рисунок', file: 'assets/sketch-v1.png' },
]
const categories = [
  { id: 'book', name: 'Книги', subjects: ['Книга на солнечном столе', 'Веер цветных страниц', 'Книги, закладка и чашка'] },
  { id: 'film', name: 'Фильмы', subjects: ['Киноплёнка в движении', 'Катушка и цветная лента', 'Рисованная кинокамера'] },
  { id: 'series', name: 'Сериалы', subjects: ['Уютный вечер с сериалом', 'Ритм телевизионных экранов', 'Телевизор и кресло'] },
  { id: 'theatre', name: 'Спектакли', subjects: ['Маски и свет сцены', 'Театральный плакат', 'Занавес и рисованные маски'] },
  { id: 'music', name: 'Музыка', subjects: ['Пластинка и цветной ритм', 'Винил крупным планом', 'Конверт и свободные штрихи'] },
  { id: 'exhibition', name: 'Выставки и музеи', subjects: ['Цветная галерея', 'Картина как плакат', 'Картины на полке'] },
  { id: 'concert', name: 'Концерты', subjects: ['Микрофон в софитах', 'Свет и энергия сцены', 'Гитара перед выступлением'] },
  { id: 'podcast', name: 'Подкасты', subjects: ['Микрофон и звуковые волны', 'Ритм разговора', 'Микрофон и синие наушники'] },
  { id: 'lecture', name: 'Лекции', subjects: ['Блокнот, карандаш и экран', 'Плакат про новые идеи', 'Рисунок на полях конспекта'] },
]
const storageKey = 'aftertaste:cover-study:v4'
let selection = {}
try {
  const saved = JSON.parse(localStorage.getItem(storageKey) || '{}')
  for (const category of categories) {
    if (styles.some(style => style.id === saved?.[category.id])) selection[category.id] = saved[category.id]
  }
} catch { /* A new preview works even when browser storage is unavailable. */ }
let view = 'compare'
let zoomCategory = 0
let zoomStyle = 0
const comparison = document.querySelector('#comparison')
const dialog = document.querySelector('#zoom')
const feedback = document.querySelector('#feedback')
const escapeText = value => String(value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character])

function coverStyle(categoryIndex, styleIndex) {
  const x = categoryIndex % 3 * 50
  const y = Math.floor(categoryIndex / 3) * 50
  return `background-image:url('${styles[styleIndex].file}');background-position:${x}% ${y}%`
}
function option(category, categoryIndex, style, styleIndex, chosenView = false) {
  const selected = selection[category.id] === style.id
  const subject = category.subjects[styleIndex]
  return `<article class="variant${selected ? ' is-selected' : ''}">
    ${chosenView ? `<h2 class="chosen-title">${escapeText(category.name)}</h2>` : ''}
    <button type="button" class="art-button" data-zoom="${categoryIndex}" data-style="${styleIndex}" aria-label="Рассмотреть: ${escapeText(category.name)}, ${escapeText(style.name)}">
      <span class="cover" style="${coverStyle(categoryIndex, styleIndex)}" role="img" aria-label="${escapeText(subject)}"></span>
      <span class="enlarge-hint" aria-hidden="true">Рассмотреть</span>
    </button>
    <p class="subject">${escapeText(subject)}</p>
    ${chosenView
      ? `<button class="change-button" type="button" data-change="${category.id}">${style.short} · изменить</button>`
      : `<label class="choice"><input type="radio" name="${category.id}" value="${style.id}" aria-label="${escapeText(category.name)}: ${escapeText(style.name)}" ${selected ? 'checked' : ''} /><span>${style.short}</span><span class="chosen-label" aria-hidden="true">Выбрано</span></label>`}
  </article>`
}
function render() {
  const count = Object.keys(selection).length
  document.querySelector('#selected-count').textContent = `${count} / ${categories.length}`
  document.querySelector('#export').disabled = !count
  document.querySelector('#reset-all').disabled = !count
  document.querySelectorAll('[data-view]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.view === view)))
  if (view === 'selected') {
    const chosen = categories.flatMap((category, index) => {
      const styleIndex = styles.findIndex(style => style.id === selection[category.id])
      return styleIndex < 0 ? [] : [option(category, index, styles[styleIndex], styleIndex, true)]
    })
    comparison.innerHTML = chosen.length
      ? `<div class="selected-grid">${chosen.join('')}</div>`
      : '<div class="empty-selection"><h2>Набор ещё не выбран</h2><p>Открой сравнение и отметь понравившиеся обложки.</p><button type="button" class="primary-button" data-view="compare">К сравнению</button></div>'
  } else {
    comparison.innerHTML = categories.map((category, index) => `<section id="${category.id}" class="category-section" aria-labelledby="title-${category.id}">
      <div class="category-heading"><h2 id="title-${category.id}">${escapeText(category.name)}</h2>${selection[category.id] ? `<button class="text-button" data-reset="${category.id}" type="button">Снять выбор</button>` : ''}</div>
      <div class="variant-grid">${styles.map((style, styleIndex) => option(category, index, style, styleIndex)).join('')}</div>
    </section>`).join('')
  }
}
function saveSelection(categoryId, styleId) {
  selection[categoryId] = styleId
  persist()
  render()
  feedback.textContent = `${categories.find(category => category.id === categoryId).name}: выбран ${styles.find(style => style.id === styleId).short.toLowerCase()}`
}
function persist() {
  try { localStorage.setItem(storageKey, JSON.stringify(selection)) } catch { /* The current preview stays usable without storage. */ }
}
function showZoom(categoryIndex, styleIndex) {
  zoomCategory = categoryIndex
  zoomStyle = styleIndex
  updateZoom()
  if (!dialog.open) dialog.showModal()
}
function updateZoom() {
  const category = categories[zoomCategory]
  const style = styles[zoomStyle]
  const selected = selection[category.id] === style.id
  document.querySelector('#zoom-title').textContent = category.name
  document.querySelector('#zoom-subtitle').textContent = `${style.name} · ${category.subjects[zoomStyle]}`
  const art = document.querySelector('#zoom-art')
  art.style.cssText = coverStyle(zoomCategory, zoomStyle)
  art.setAttribute('aria-label', `${category.name}: ${category.subjects[zoomStyle]}`)
  document.querySelector('#zoom-position').textContent = `${zoomStyle + 1} / ${styles.length}`
  const button = document.querySelector('#zoom-select')
  button.textContent = selected ? 'Уже выбрано' : `Выбрать для «${category.name}»`
  button.disabled = selected
}
function changeView(nextView) {
  view = nextView
  render()
}
function returnToCategory(id) {
  changeView('compare')
  document.querySelector(`#${id}`)?.scrollIntoView({ block: 'start' })
}
document.querySelector('#category-nav').innerHTML = categories.map(category => `<a href="#${category.id}" data-category="${category.id}">${category.name}</a>`).join('')
document.addEventListener('click', event => {
  const button = event.target.closest('button')
  if (button?.dataset.view) changeView(button.dataset.view)
  if (button?.dataset.zoom !== undefined) showZoom(Number(button.dataset.zoom), Number(button.dataset.style))
  if (button?.dataset.change) returnToCategory(button.dataset.change)
  if (button?.dataset.reset) { delete selection[button.dataset.reset]; persist(); render() }
  const categoryLink = event.target.closest('[data-category]')
  if (categoryLink) { event.preventDefault(); returnToCategory(categoryLink.dataset.category) }
})
comparison.addEventListener('change', event => {
  const input = event.target
  if (!(input instanceof HTMLInputElement) || input.type !== 'radio') return
  const categoryId = input.name
  const styleId = input.value
  saveSelection(categoryId, styleId)
  comparison.querySelector(`input[name="${categoryId}"][value="${styleId}"]`)?.focus({ preventScroll: true })
})
document.querySelector('#reset-all').addEventListener('click', () => { selection = {}; persist(); render(); feedback.textContent = 'Выбор сброшен' })
document.querySelector('#export').addEventListener('click', () => {
  const chosen = categories.filter(category => selection[category.id]).map(category => ({ category: category.id, name: category.name, style: selection[category.id] }))
  const file = new Blob([JSON.stringify({ prototype: 'category-covers-v4', selected: chosen }, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = 'aftertaste-cover-selection-v4.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
})
document.querySelector('#zoom-close').addEventListener('click', () => dialog.close())
document.querySelector('#zoom-prev').addEventListener('click', () => { zoomStyle = (zoomStyle + styles.length - 1) % styles.length; updateZoom() })
document.querySelector('#zoom-next').addEventListener('click', () => { zoomStyle = (zoomStyle + 1) % styles.length; updateZoom() })
document.querySelector('#zoom-select').addEventListener('click', () => { saveSelection(categories[zoomCategory].id, styles[zoomStyle].id); updateZoom() })
dialog.addEventListener('keydown', event => {
  if (event.key === 'Escape') { event.preventDefault(); dialog.close(); return }
  if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return
  event.preventDefault()
  zoomStyle = (zoomStyle + styles.length + (event.key === 'ArrowRight' ? 1 : -1)) % styles.length
  updateZoom()
})
dialog.addEventListener('click', event => {
  if (event.target !== dialog) return
  const rect = dialog.getBoundingClientRect()
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close()
})
dialog.addEventListener('close', () => comparison.querySelector(`[data-zoom="${zoomCategory}"]`)?.focus({ preventScroll: true }))
render()
