<template>
  <div
    ref="root"
    class="field field--floating"
    :class="{ 'field--validated': error !== undefined, 'field--invalid': error, 'field--filled': hasValue, 'field--open': isOpen }"
  >
    <div class="field__control">
      <input
        :id="id"
        ref="input"
        v-bind="$attrs"
        type="text"
        role="combobox"
        :value="model ?? ''"
        autocomplete="off"
        aria-autocomplete="list"
        :aria-expanded="isOpen"
        :aria-controls="listId"
        :aria-activedescendant="activeOptionId"
        :aria-invalid="!!error"
        :aria-describedby="describedBy"
        @input="onInput"
        @focus="onFocus"
        @keydown="onKeydown"
        @blur="close"
      />
      <label class="field__label" :for="id">{{ label }}</label>
      <span v-if="optional" :id="`${id}-optional`" class="field__optional">необязательно</span>
      <Teleport :to="popupTarget">
        <ul
          v-if="isOpen"
          :id="listId"
          ref="dropdown"
          :style="floatingStyles"
          class="select-dropdown autocomplete-dropdown"
          role="listbox"
          :aria-label="label"
          :aria-busy="loading"
        >
          <template v-for="row in rows" :key="row.kind === 'option' ? row.option.key : `${row.kind}-${row.text}`">
            <li v-if="row.kind === 'group'" class="autocomplete-group" role="presentation">{{ row.text }}</li>
            <li v-else-if="row.kind === 'status'" class="autocomplete-status" role="presentation">{{ row.text }}</li>
            <li
              v-else-if="row.kind === 'option'"
              :id="optionId(row.index)"
              class="select-option autocomplete-option"
              :class="{ 'is-active': row.index === activeIndex }"
              role="option"
              :aria-selected="row.index === activeIndex"
              @mousedown.prevent
              @click="select(row.option)"
              @pointermove="activeIndex = row.index"
            >
              <span class="autocomplete-option__label">{{ row.option.label }}</span>
              <span v-if="row.option.meta" class="autocomplete-option__meta">{{ row.option.meta }}</span>
            </li>
          </template>
        </ul>
      </Teleport>
      <small v-if="error" :id="`${id}-error`" class="field__error" role="alert">{{ error }}</small>
    </div>
    <span v-if="error !== undefined" class="field__error-space" aria-hidden="true">{{ error || ' ' }}</span>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { autoUpdate, flip, offset, shift, size, useFloating } from '@floating-ui/vue'
import { usePopupTarget } from '@/shared/composables/usePopupTarget'

export interface AutocompleteOption {
  key: string
  label: string
  /** Вторая строка: год, оригинальное название, автор. */
  meta?: string
  /** Подпись группы — «Из твоих записей», «Из TMDB». */
  group?: string
}

defineOptions({ inheritAttrs: false })
const props = defineProps<{
  id: string
  label: string
  error?: string
  optional?: boolean
  options: readonly AutocompleteOption[]
  /** Варианты ещё подгружаются: пустой список показывает «Ищем…», а не закрывается. */
  loading?: boolean
}>()
const emit = defineEmits<{
  /** Пользователь печатает или вернулся в поле: родитель подбирает варианты под текст. */
  search: [text: string]
  select: [option: AutocompleteOption]
}>()
const model = defineModel<string>()

const root = ref<HTMLElement>()
const input = ref<HTMLInputElement>()
const dropdown = ref<HTMLElement>()
const popupTarget = usePopupTarget(root)
const { floatingStyles } = useFloating(input, dropdown, {
  strategy: 'fixed',
  placement: 'bottom-start',
  whileElementsMounted: autoUpdate,
  middleware: [
    offset(6),
    flip({ padding: 8 }),
    shift({ padding: 8 }),
    size({
      padding: 8,
      apply({ rects, availableHeight, availableWidth, elements }) {
        Object.assign(elements.floating.style, {
          width: `${Math.min(rects.reference.width, availableWidth)}px`,
          maxHeight: `${Math.max(0, Math.min(300, availableHeight))}px`,
        })
      },
    }),
  ],
})

// Список открывается только по действию человека: подстановка значения после выбора его не открывает.
const wanted = ref(false)
const activeIndex = ref(-1)
const isOpen = computed(() => wanted.value && (props.options.length > 0 || props.loading))
const hasValue = computed(() => !!model.value)
const listId = computed(() => `${props.id}-suggestions`)
const activeOptionId = computed(() => (isOpen.value && activeIndex.value >= 0 ? optionId(activeIndex.value) : undefined))
const describedBy = computed(() => [props.error ? `${props.id}-error` : '', props.optional ? `${props.id}-optional` : ''].filter(Boolean).join(' ') || undefined)

type Row =
  | { kind: 'group' | 'status'; text: string }
  | { kind: 'option'; option: AutocompleteOption; index: number }
const rows = computed<Row[]>(() => {
  const result: Row[] = []
  let group: string | undefined
  props.options.forEach((option, index) => {
    // Подпись всегда говорит, откуда вариант: каталоги (TMDB) требуют указывать источник.
    if (option.group && option.group !== group) result.push({ kind: 'group', text: option.group })
    group = option.group
    result.push({ kind: 'option', option, index })
  })
  if (props.loading) result.push({ kind: 'status', text: 'Ищем…' })
  return result
})

function optionId(index: number) {
  return `${props.id}-suggestion-${index}`
}

function onInput(event: Event) {
  const value = (event.target as HTMLInputElement).value
  model.value = value
  wanted.value = true
  activeIndex.value = -1
  emit('search', value)
}

function onFocus() {
  wanted.value = true
  activeIndex.value = -1
  emit('search', model.value ?? '')
}

function close() {
  wanted.value = false
  activeIndex.value = -1
}

function select(option: AutocompleteOption) {
  emit('select', option)
  close()
}

async function revealActive() {
  await nextTick()
  const option = dropdown.value?.querySelector<HTMLElement>(`#${CSS.escape(optionId(activeIndex.value))}`)
  option?.scrollIntoView({ block: 'nearest' })
}

function onKeydown(event: KeyboardEvent) {
  if (event.isComposing) return
  if (event.key === 'Escape' && isOpen.value) {
    // Сначала закрываем список, а не модалку вокруг.
    event.preventDefault()
    event.stopPropagation()
    close()
  } else if (event.key === 'Tab') {
    close()
  } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault()
    if (!isOpen.value) {
      onFocus()
      return
    }
    const last = props.options.length - 1
    if (last < 0) return
    const step = event.key === 'ArrowDown' ? 1 : -1
    activeIndex.value = activeIndex.value < 0 ? (step > 0 ? 0 : last) : Math.max(0, Math.min(last, activeIndex.value + step))
    void revealActive()
  } else if (event.key === 'Enter' && isOpen.value) {
    const option = props.options[activeIndex.value]
    // Без выбранного варианта Enter работает как обычно — отправляет форму.
    if (option) {
      event.preventDefault()
      select(option)
    } else close()
  }
}

function onOutsidePointer(event: PointerEvent) {
  if (!isOpen.value || !(event.target instanceof Node) || root.value?.contains(event.target) || dropdown.value?.contains(event.target)) return
  close()
}

onMounted(() => document.addEventListener('pointerdown', onOutsidePointer, true))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onOutsidePointer, true))
</script>

<style scoped lang="scss" src="@/styles/ui/autocomplete-input.scss"></style>
