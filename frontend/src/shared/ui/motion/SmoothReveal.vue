<template>
  <Transition :css="false" @enter="enter" @leave="leave">
    <div v-if="show" class="smooth-reveal"><slot /></div>
  </Transition>
</template>

<script setup lang="ts">
// Плавно раскрывает и сворачивает поле или группу полей: высота, отступ до
// соседа (gap родителя) и прозрачность меняются вместе, соседи не прыгают.
defineProps<{ show: boolean }>()

const DURATION = 300
const EASING = 'cubic-bezier(0.4, 0, 0.2, 1)'
let running: Animation | undefined
// Доля раскрытия, с которой продолжить, если переключили на полпути.
let opening = false

function openness() {
  const progress = running?.effect?.getComputedTiming().progress
  if (progress === null || progress === undefined) return undefined
  return opening ? progress : 1 - progress
}

function animate(element: HTMLElement, from: number, to: number, done: () => void) {
  running?.cancel()
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return done()
  const height = element.offsetHeight
  const gap = element.parentElement ? parseFloat(getComputedStyle(element.parentElement).rowGap) || 0 : 0
  const frame = (share: number) => ({
    height: `${height * share}px`,
    marginBottom: `${-gap * (1 - share)}px`,
    opacity: share,
  })
  // Обрезаем только по вертикали: ленты и обводки фокуса выходят за бока.
  element.style.overflow = 'visible clip'
  opening = to > from
  const animation = element.animate([frame(from), frame(to)], { duration: DURATION, easing: EASING, fill: 'both' })
  running = animation
  animation.onfinish = () => {
    done()
    element.style.overflow = ''
    animation.cancel()
    if (running === animation) running = undefined
  }
}

function enter(element: Element, done: () => void) {
  animate(element as HTMLElement, openness() ?? 0, 1, done)
}
function leave(element: Element, done: () => void) {
  const target = element as HTMLElement
  target.inert = true
  animate(target, openness() ?? 1, 0, done)
}
</script>

<style scoped lang="scss" src="@/styles/ui/smooth-reveal.scss"></style>
