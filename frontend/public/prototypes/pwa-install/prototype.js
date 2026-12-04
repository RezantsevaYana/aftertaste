const $ = id => document.getElementById(id)
const guide = $('guide')
const key = 'aftertaste-pwa-prototype-dismissed'
const devicePlatform = navigator.userAgentData?.platform || navigator.platform || ''
const userAgent = navigator.userAgent
const isAndroid = /Android/i.test(devicePlatform + ' ' + userAgent)
// Kerr also recognises iPadOS when it reports the desktop Mac platform.
const isIOS = /iPhone|iPad|iPod/i.test(userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const isMobile = isAndroid || isIOS || navigator.userAgentData?.mobile === true || /Mobile|Tablet/i.test(userAgent)
const platformSwitch = guide.querySelector('.platforms')
const isEmbedded = /Telegram|Instagram|FBAN|FBAV|; wv\)|Line\//i.test(userAgent)
const note = guide.querySelector('.note')
if (isEmbedded) note.textContent = 'Открой сайт во внешнем браузере через меню этого приложения.'
let previous
function stored() { try { return localStorage.getItem(key) === 'yes' } catch { return false } }
function remember(value) { try { value ? localStorage.setItem(key, 'yes') : localStorage.removeItem(key) } catch {} }
function sync() {
  const standalone = $('pwa').checked || matchMedia('(display-mode: standalone)').matches || navigator.standalone === true
  $('invite').hidden = standalone || stored()
  document.querySelectorAll('.install').forEach(button => button.hidden = standalone)
  if(standalone && guide.open) guide.close()
}
function dismiss() { remember(true); sync() }
function platform(android) {
  note.hidden = false
  guide.querySelector('.content > p').textContent = 'Открывай коллекцию с главного экрана.'
  $('ios').setAttribute('aria-pressed', String(!android))
  $('android').setAttribute('aria-pressed', String(android))
  $('browser').textContent = android ? 'В Chrome на Android:' : 'Чтобы добавить сайт на iPhone или iPad:'
  const steps = android
    ? ['Нажми <strong>меню ⋮</strong> в браузере.', 'Выбери <strong>«Добавить на главный экран» → «Установить»</strong>. Название пункта может отличаться.', 'Подтверди установку. Готово!']
    : ['Нажми кнопку <strong>«Поделиться»</strong> в браузере.', 'Выбери <strong>«На экран „Домой“»</strong>.', 'Подтверди кнопкой <strong>«Добавить»</strong> в правом верхнем углу.']
  $('steps').innerHTML = steps.map(step => `<li><div>${step}</div></li>`).join('')
}
function computer() {
  $('ios').setAttribute('aria-pressed', 'false')
  $('android').setAttribute('aria-pressed', 'false')
  note.hidden = true
  guide.querySelector('.content > p').textContent = 'Запускай коллекцию в отдельном окне.'
  const safari = /Mac/i.test(devicePlatform) && /Safari/i.test(userAgent) && !/Chrome|Chromium|Edg|OPR/i.test(userAgent)
  $('browser').textContent = safari ? 'В Safari на Mac:' : 'В Chrome на компьютере:'
  const steps = safari
    ? ['В меню <strong>«Файл»</strong> выбери <strong>«Добавить в Dock»</strong>.', 'Подтверди название кнопкой <strong>«Добавить»</strong>.', 'Открывай Aftertaste из <strong>Dock</strong>.']
    : ['Открой сайт в <strong>Chrome</strong>.', 'Нажми значок <strong>установки</strong> справа в адресной строке, если он доступен.', 'Нажми <strong>«Установить»</strong> в окне браузера.']
  $('steps').innerHTML = steps.map(step => `<li><div>${step}</div></li>`).join('')
}
function openGuide(button) {
  previous = button
  dismiss()
  $('menu').hidden = true
  $('account').setAttribute('aria-expanded', 'false')
  if (!guide.open) guide.showModal()
}
document.querySelectorAll('.install').forEach(button => button.onclick = () => openGuide(button))
$('preview-guide').onclick = () => {
  $('pwa').checked = false
  sync()
  openGuide($('preview-guide'))
}
$('ios').onclick = () => platform(false)
$('android').onclick = () => platform(true)
$('dismiss').onclick = $('later').onclick = dismiss
$('reset').onclick = () => { remember(false); $('pwa').checked = false; sync() }
$('pwa').onchange = sync
$('account').onclick = () => { $('menu').hidden = !$('menu').hidden; $('account').setAttribute('aria-expanded', String(!$('menu').hidden)) }
$('done').onclick = () => guide.close()
guide.addEventListener('click', event => { if(event.target === guide) { const r = guide.getBoundingClientRect(); if(event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) guide.close() } })
guide.addEventListener('close', () => { if(previous && !previous.hidden && previous.offsetParent) previous.focus(); else $('account').focus() })
document.addEventListener('keydown', event => { if(event.key === 'Escape') { $('menu').hidden = true; $('account').setAttribute('aria-expanded', 'false') } })
let startY = null
$('handle').addEventListener('touchstart', event => { startY = event.touches[0].clientY }, { passive: true })
$('handle').addEventListener('touchend', event => { if(startY !== null && event.changedTouches[0].clientY - startY > 50) guide.close(); startY = null }, { passive: true })
platformSwitch.hidden = !isMobile
if (isMobile) platform(isAndroid)
else computer()
if (!isMobile) {
  document.querySelector('#invite p').textContent = 'Установи Aftertaste — открывай коллекцию в отдельном окне.'
}
matchMedia('(display-mode: standalone)').addEventListener('change', sync)
sync()

if (new URLSearchParams(location.search).get('guide') === '1') openGuide($('preview-guide'))
