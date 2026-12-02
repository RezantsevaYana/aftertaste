import {
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  watch,
  type ComputedRef,
} from 'vue'
import type { AdminQuery } from '@/api/admin'

export function useAdminList<T>(
  loader: (query: AdminQuery, signal?: AbortSignal) => Promise<T>,
  filters: ComputedRef<AdminQuery>,
) {
  const data = shallowRef<T>()
  const page = ref(1)
  const loading = ref(false)
  const error = ref('')
  let generation = 0
  let controller: AbortController | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  function cancel() {
    generation++
    controller?.abort()
  }
  async function refresh() {
    clearTimeout(timer)
    timer = undefined
    cancel()
    const version = generation
    controller = new AbortController()
    loading.value = true
    error.value = ''
    try {
      const result = await loader(
        { ...filters.value, page: page.value },
        controller.signal,
      )
      if (version === generation) data.value = result
    } catch (cause) {
      if (version === generation)
        error.value =
          cause instanceof Error ? cause.message : 'Не удалось загрузить список'
    } finally {
      if (version === generation) loading.value = false
    }
  }
  watch(
    filters,
    () => {
      clearTimeout(timer)
      cancel()
      loading.value = true
      timer = setTimeout(() => {
        void refresh()
      }, 350)
      page.value = 1
    },
    { deep: true, flush: 'sync' },
  )
  watch(
    page,
    () => {
      if (!timer) void refresh()
    },
    { flush: 'sync' },
  )
  onMounted(() => {
    void refresh()
  })
  onBeforeUnmount(() => {
    clearTimeout(timer)
    cancel()
  })
  return { data, page, loading, error, refresh }
}
