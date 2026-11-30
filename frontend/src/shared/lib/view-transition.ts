import { nextTick } from 'vue'

let activeTransition: ViewTransition | undefined

// Keep state updates and scroll restoration inside the same screen transition.
export async function transitionView(update: () => void | Promise<void>) {
  activeTransition?.skipTransition()
  const apply = async () => {
    await update()
    await nextTick()
  }
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!document.startViewTransition || reducedMotion) {
    await apply()
    if (!reducedMotion) {
      document.querySelector('.page-stage')?.animate(
        [{ opacity: 0 }, { opacity: 1 }],
        { duration: 280, easing: 'ease-out' },
      )
    }
    return
  }
  activeTransition = document.startViewTransition(apply)
  await activeTransition.updateCallbackDone
}
