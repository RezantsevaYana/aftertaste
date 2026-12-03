import { nextTick } from 'vue'

let activeTransition: ViewTransition | undefined

// Keep state updates and scroll restoration inside the same screen transition.
export async function transitionView(
  update: () => void | Promise<void>,
  fallbackSelector?: string,
) {
  const selector = fallbackSelector ?? '.page-stage'
  const previousTop = fallbackSelector
    ? document.querySelector(selector)?.getBoundingClientRect().top
    : undefined
  activeTransition?.skipTransition()
  const apply = async () => {
    await update()
    await nextTick()
  }
  const reducedMotion = window.matchMedia(
    '(prefers-reduced-motion: reduce)',
  ).matches
  if (!document.startViewTransition || reducedMotion) {
    await apply()
    if (!reducedMotion) {
      const element = document.querySelector(selector)
      const offset =
        previousTop !== undefined && element
          ? previousTop - element.getBoundingClientRect().top
          : 0
      element?.animate(
        [
          { opacity: 0, transform: `translateY(${offset}px)` },
          { opacity: 1, transform: 'translateY(0)' },
        ],
        { duration: 280, easing: 'ease-out' },
      )
    }
    return
  }
  activeTransition = document.startViewTransition(apply)
  await activeTransition.updateCallbackDone
}
