import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'

// Count complete rows for the visible part of the list and keep one spare row.
export function useCatalogViewport(root: Ref<HTMLElement | undefined>) {
  const pageSize = ref(6)
  const prefetchDistance = ref(80)
  let resizeObserver: ResizeObserver | undefined
  let frame: number | undefined

  function measure() {
    const grid = root.value?.querySelector<HTMLElement>('.entry-grid, .skeleton-grid')
    if (!grid?.getClientRects().length) return
    const style = getComputedStyle(grid)
    const columns = style.display === 'grid' ? style.gridTemplateColumns.split(' ').filter(Boolean).length : 1
    const cards = Array.from(grid.children).slice(0, columns)
    const height = Math.max(...cards.map(card => card.getBoundingClientRect().height), 1)
    const gap = Number.parseFloat(style.rowGap) || 0
    const controlsBottom = root.value?.querySelector('.catalog-controls')?.getBoundingClientRect().bottom ?? 0
    const top = Math.max(0, grid.getBoundingClientRect().top, controlsBottom)
    const available = Math.max(0, window.innerHeight - top)
    const visibleRows = Math.ceil(available / (height + gap))
    pageSize.value = Math.min(60, Math.max(columns, (visibleRows + 1) * columns))
    prefetchDistance.value = Math.round(Math.max(24, Math.min(height / 2, window.innerHeight * 0.2)))
  }
  function scheduleMeasure() {
    if (frame !== undefined) cancelAnimationFrame(frame)
    frame = requestAnimationFrame(measure)
  }
  onMounted(() => {
    measure()
    resizeObserver = new ResizeObserver(scheduleMeasure)
    if (root.value) resizeObserver.observe(root.value)
    window.addEventListener('resize', scheduleMeasure, { passive: true })
  })
  onBeforeUnmount(() => {
    resizeObserver?.disconnect()
    window.removeEventListener('resize', scheduleMeasure)
    if (frame !== undefined) cancelAnimationFrame(frame)
  })
  return { pageSize, prefetchDistance, measure }
}
