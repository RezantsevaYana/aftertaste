import { computed, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'

// Пальцем шторку тянут вниз за полоску, заголовок или любое место окна, пока
// содержимое прокручено до верха; дальше жест отдаётся обычной прокрутке.
// Мышью и стилусом — за верхнюю полоску.
const DRAG_START = 6
const FLICK_DISTANCE = 24
const FLICK_VELOCITY = 0.3
export function useBottomSheet(
  dialog: Ref<HTMLDialogElement | undefined>,
  close: () => void,
  canClose: () => boolean = () => true,
) {
  const mobile = ref(false)
  const dragging = ref(false)
  const closing = ref(false)
  const offset = ref(0)
  const style = computed(() => ({ '--sheet-offset': `${offset.value}px` }))
  let media: MediaQueryList | undefined
  let pointerId: number | undefined
  let startY = 0
  let startX = 0
  let touch: 'idle' | 'pending' | 'dragging' = 'idle'
  // Скорость берём по последним движениям пальца, а не по всему жесту.
  let samples: { y: number; time: number }[] = []

  function reset() {
    dragging.value = false
    touch = 'idle'
    pointerId = undefined
    offset.value = 0
  }
  function updateMedia() {
    mobile.value = media?.matches ?? false
    reset()
  }
  function requestClose() {
    if (closing.value) return
    if (!canClose()) {
      reset()
      return
    }
    closing.value = true
    dragging.value = false
    // Transition в BaseModal завершает удаление окна после анимации.
    close()
  }
  function track(y: number, time: number) {
    samples.push({ y, time })
    samples = samples.filter(sample => time - sample.time <= 100)
  }
  function release(y: number, time: number) {
    const distance = Math.max(0, y - startY)
    const first = samples[0]
    const last = samples.at(-1)
    // Палец остановился перед отпусканием — это не смахивание.
    const velocity = first && last && time - last.time <= 100
      ? (last.y - first.y) / Math.max(1, last.time - first.time)
      : 0
    const threshold = Math.min(100, (dialog.value?.clientHeight ?? 400) * 0.25)
    const pulledBack = velocity < -0.1
    if (!pulledBack && (distance >= threshold || (distance > FLICK_DISTANCE && velocity > FLICK_VELOCITY))) requestClose()
    else reset()
  }

  // Можно ли тянуть окно от этого места: меню и календари поверх окна, поле,
  // в котором печатают, и уже прокрученные блоки живут своей жизнью.
  function canDragFrom(target: EventTarget | null) {
    const root = dialog.value
    if (!(target instanceof Element) || !root || root.classList.contains('modal--cover')) return false
    if (!target.closest('.modal__drag-area, .modal__body, .modal__footer')) return false
    if (target === document.activeElement && target.matches('input, textarea')) return false
    for (let element: Element | null = target; element && element !== root; element = element.parentElement) {
      if (element.scrollTop > 0) return false
    }
    return true
  }
  function onTouchStart(event: TouchEvent) {
    if (touch === 'dragging') { reset(); return }
    touch = 'idle'
    const point = event.touches[0]
    if (!point || event.touches.length > 1 || !mobile.value || closing.value || !canDragFrom(event.target)) return
    touch = 'pending'
    startX = point.clientX
    startY = point.clientY
    samples = []
    track(point.clientY, event.timeStamp)
  }
  function onTouchMove(event: TouchEvent) {
    const point = event.touches[0]
    if (touch === 'idle' || !point) return
    const down = point.clientY - startY
    if (touch === 'pending') {
      // Вверх, вбок (лента оценок) или прокрутка уже началась — не мешаем.
      if (!event.cancelable || down < 0 || Math.abs(point.clientX - startX) > down) { touch = 'idle'; return }
      // Safari решает, прокручивать ли блок, по первому же движению.
      event.preventDefault()
      if (down < DRAG_START) return
      touch = 'dragging'
      dragging.value = true
      startY = point.clientY
    }
    if (event.cancelable) event.preventDefault()
    track(point.clientY, event.timeStamp)
    offset.value = Math.max(0, point.clientY - startY)
  }
  function onTouchEnd(event: TouchEvent) {
    const point = event.changedTouches[0]
    if (touch === 'dragging' && point) release(point.clientY, event.timeStamp)
    touch = 'idle'
  }
  function onTouchCancel() {
    if (touch === 'dragging' && !closing.value) reset()
    touch = 'idle'
  }
  watch(dialog, (element, _, onCleanup) => {
    if (!element) return
    element.addEventListener('touchstart', onTouchStart, { passive: true })
    element.addEventListener('touchmove', onTouchMove, { passive: false })
    element.addEventListener('touchend', onTouchEnd)
    element.addEventListener('touchcancel', onTouchCancel)
    onCleanup(() => {
      element.removeEventListener('touchstart', onTouchStart)
      element.removeEventListener('touchmove', onTouchMove)
      element.removeEventListener('touchend', onTouchEnd)
      element.removeEventListener('touchcancel', onTouchCancel)
    })
  }, { flush: 'post' })

  function onPointerDown(event: PointerEvent) {
    if (event.pointerType === 'touch') return
    if (!mobile.value || closing.value || !event.isPrimary || event.button !== 0) return
    if ((event.target as HTMLElement).closest('button, input, a, select, textarea')) return
    pointerId = event.pointerId
    startY = event.clientY
    samples = []
    track(event.clientY, event.timeStamp)
    dragging.value = true
    ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  }
  function onPointerMove(event: PointerEvent) {
    if (event.pointerId !== pointerId || !dragging.value) return
    track(event.clientY, event.timeStamp)
    offset.value = Math.max(0, event.clientY - startY)
  }
  function onPointerUp(event: PointerEvent) {
    if (event.pointerId !== pointerId || !dragging.value) return
    pointerId = undefined
    release(event.clientY, event.timeStamp)
  }
  function onPointerCancel(event: PointerEvent) {
    // У касания браузер сам захватывает и отпускает палец — этим жестом заняты touch-события.
    if (event.pointerId !== pointerId) return
    if (!closing.value) reset()
  }
  onMounted(() => {
    media = window.matchMedia('(max-width: 480px)')
    updateMedia()
    media.addEventListener('change', updateMedia)
  })
  onBeforeUnmount(() => {
    media?.removeEventListener('change', updateMedia)
  })
  return { dragging, closing, style, requestClose, onPointerDown, onPointerMove, onPointerUp, onPointerCancel }
}
