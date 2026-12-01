<template>
  <BaseModal ref="modal" title="Выбрать за меня" compact :before-close="beforeClose" @close="emit('close')">
    <div class="plan-picker">
      <nav v-sliding-tabs class="picker-progress" aria-label="Шаги подбора">
        <button v-for="item in steps" :key="item.value" type="button" :aria-current="activeStep === item.value ? 'step' : undefined" :disabled="!item.available || accepting" @click="goTo(item.value)"><BaseIcon icon="lucide:check" :class="{ 'picker-progress-complete': item.done }" />{{ item.label }}</button>
      </nav>
      <div ref="stage" class="picker-stage" :style="stageStyle" :aria-busy="pending || optionsLoading">
        <div ref="stageContent" class="picker-stage-content">
          <Transition name="picker-step" @after-enter="focusHeading">
            <section v-if="step === 'category'" key="category" class="picker-step">
              <h3 ref="stepHeading" tabindex="-1">С чего начнём?</h3>
              <p class="picker-description">Выбираем из всех твоих планов, без ограничений по датам.</p>
              <div v-if="optionsLoading" class="picker-category-grid" role="status" aria-label="Загружаем категории"><BaseSkeleton v-for="index in 6" :key="index" class="picker-category-skeleton" /></div>
              <div v-else-if="optionsError" class="picker-load-error"><p role="alert">{{ optionsError }}</p><BaseButton variant="text" rotate-icon @click="loadOptions"><BaseIcon icon="lucide:rotate-ccw" />Попробовать снова</BaseButton></div>
              <fieldset v-else class="picker-category-grid"><legend class="picker-sr-only">Выбери категорию</legend>
                <label v-for="item in categoryChoices" :key="item.value" class="picker-category" :class="{ 'picker-category--chosen': category === item.value, 'picker-category--empty': !item.count }">
                  <input v-model="category" :name="categoryGroup" type="radio" :value="item.value" :disabled="!item.count" />
                  <BaseIcon :icon="item.icon" /><span><strong>{{ item.label }}</strong><small>Планов: {{ item.count }}</small></span><BaseIcon v-if="category === item.value" class="picker-category-check" icon="lucide:check" />
                </label>
              </fieldset>
              <p v-if="!optionsLoading && !optionsError && !allCount" class="picker-note">Сначала добавь что-нибудь в планы — и будет из чего выбрать.</p>
              <p v-else-if="!optionsLoading && !optionsError && !candidateCount" class="picker-note">В этой категории пока нет планов. Выбери другую.</p>
            </section>
            <section v-else-if="step === 'genres'" key="genres" class="picker-step">
              <h3 ref="stepHeading" tabindex="-1">{{ genreHeading }}</h3>
              <p class="picker-description" :class="{ 'picker-no-genres': !availableGenres.length }">{{ genreDescription }}</p>
              <BaseButton v-if="availableGenres.length" variant="text" :aria-pressed="!genres.length" @click="genres = []"><BaseIcon :icon="genres.length ? 'lucide:circle' : 'lucide:circle-check'" />Любые жанры</BaseButton>
              <fieldset v-if="availableGenres.length" class="picker-genres"><legend class="picker-sr-only">Выбери один или несколько жанров</legend>
                <label v-for="item in availableGenres" :key="item.value" class="picker-genre" :class="{ 'picker-genre--chosen': genres.includes(item.value) }"><input v-model="genres" type="checkbox" :value="item.value" :disabled="genres.length >= 30 && !genres.includes(item.value)" /><BaseIcon :icon="genres.includes(item.value) ? 'lucide:check' : 'lucide:plus'" /><span>{{ item.value }}</span><small>{{ item.count }}</small></label>
              </fieldset>
              <p class="picker-matches" role="status">Планов на выбор: <strong>{{ candidateCount }}</strong></p>
            </section>
            <section v-else-if="step === 'drawing'" key="drawing" class="picker-step picker-drawing">
              <h3 ref="stepHeading" tabindex="-1">Выбираем твой план</h3>
              <p class="picker-description">{{ categoryLabel }} · {{ selectionLabel }}</p>
              <div v-if="rouletteTitles.length" class="picker-roulette" role="status" aria-label="Выбираем случайный план">
                <BaseIcon class="picker-roulette-pointer" icon="lucide:chevron-right" />
                <div class="picker-reel-window" aria-hidden="true"><div class="picker-reel-track" :style="reelStyle"><div v-for="(title, index) in rouletteTitles" :key="index" class="picker-reel-slot">{{ title }}</div></div></div>
                <span class="picker-roulette-line" aria-hidden="true" />
              </div>
              <div v-else class="picker-drawing-loader" role="status"><VinylLoader /><span>Загружаем подходящие планы…</span></div>
              <p class="picker-note">Только из твоих планов. Ничего не меняем в коллекции.</p>
            </section>
            <section v-else-if="result" :key="resultKey" class="picker-step picker-result" :class="{ 'picker-result--accepted': accepting }" aria-label="Случайный план">
              <div class="picker-result-art">
                <LazyImage v-if="resultPhoto" class="picker-result-cover" :src="resultPhoto" :alt="result.title"><template #fallback><EntryImage class="picker-result-cover" :type="result.type" /></template></LazyImage>
                <EntryImage v-else class="picker-result-cover" :type="result.type" />
                <div v-if="accepting" class="picker-celebration">
                  <span v-for="particle in celebrationParticles" :key="particle.id" class="picker-confetti" :style="particle.style" aria-hidden="true" />
                  <span class="picker-celebration-check" aria-hidden="true"><BaseIcon icon="lucide:check" /></span>
                  <p class="picker-accepted-message" role="status">Отлично, выбор сделан!</p>
                </div>
              </div>
              <h3 ref="stepHeading" tabindex="-1">{{ result.title }}</h3>
              <p v-if="resultCreator" class="picker-result-creator">{{ resultCreator }}</p>
              <p class="picker-result-meta">{{ resultCategory }}<template v-if="resultGenre"> · {{ resultGenre }}</template></p>
              <p v-if="result.review" class="picker-result-note">{{ result.review }}</p>
              <p v-if="resultCount === 1" class="picker-note">По этим условиям нашёлся один план.</p>
            </section>
          </Transition>
        </div>
      </div>
      <p v-if="error" class="picker-error" role="alert">{{ error }}</p>
    </div>
    <template #actions><div class="modal__actions">
      <template v-if="step === 'category'"><BaseButton variant="secondary" @click="modal?.requestClose()">Закрыть</BaseButton><BaseButton :disabled="optionsLoading || !!optionsError || !candidateCount" @click="goTo('genres')">Дальше<BaseIcon icon="lucide:arrow-right" /></BaseButton></template>
      <template v-else-if="step === 'genres'"><BaseButton variant="secondary" @click="goTo('category')"><BaseIcon icon="lucide:arrow-left" />Назад</BaseButton><BaseButton :loading="pending" :disabled="!candidateCount || optionsLoading" loading-label="Выбираем…" @click="pick"><BaseIcon icon="lucide:shuffle" />Выбрать за меня</BaseButton></template>
      <template v-else-if="step === 'drawing'"><BaseButton variant="secondary" @click="goTo('genres')">Назад</BaseButton><BaseButton :disabled="!rouletteTitles.length" @click="showResultNow">Показать результат</BaseButton></template>
      <template v-else><BaseButton variant="secondary" :disabled="accepting || pending" @click="rejectResult"><BaseIcon icon="lucide:shuffle" />Давай другое</BaseButton><BaseButton :disabled="accepting || pending" @click="acceptResult"><BaseIcon icon="lucide:check" />То, что надо</BaseButton></template>
    </div></template>
  </BaseModal>
</template>

<script setup lang="ts">
import { vSlidingTabs } from '@/shared/directives/sliding-tabs'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId } from 'vue'
import { EntryImage, getEntryCategoryLabel, getPrimaryPhoto, theatreGenres, type CatalogCategory } from '@/entities/entry'
import { BaseButton, BaseIcon, BaseModal, BaseSkeleton, LazyImage, VinylLoader } from '@/shared/ui'
import { usePlanPicker, type PickerStep } from '@/pages/catalog/composables/usePlanPicker'

const props = defineProps<{
  initialCategory: CatalogCategory | 'all'
}>()
const emit = defineEmits<{
  close: []
}>()
const { step, category, genres, categoryChoices, categoryLabel, availableGenres, candidateCount, allCount, selectionLabel,
  optionsLoading, optionsError, pending, error, result, resultCount, rouletteTitles, showResultNow, loadOptions, pick, goTo, cancel } = usePlanPicker(props.initialCategory)
const accepting = ref(false)
let acceptanceTimer: ReturnType<typeof setTimeout> | undefined
const celebrationParticles = Array.from({ length: 12 }, (_, id) => ({
  id,
  style: {
    '--confetti-x': `${Math.cos(id * Math.PI / 6) * 90}px`,
    '--confetti-y': `${Math.sin(id * Math.PI / 6) * 65 - 16}px`,
    '--confetti-turn': `${id * 67}deg`,
    '--confetti-delay': `${id % 3 * 25}ms`,
  },
}))
const modal = ref<InstanceType<typeof BaseModal>>()
const categoryGroup = useId()
const stepHeading = ref<HTMLElement>()
const stage = ref<HTMLElement>()
const stageContent = ref<HTMLElement>()
const stageHeight = ref<number>()
const stageStyle = computed(() => stageHeight.value ? { height: `${stageHeight.value}px` } : undefined)
const activeStep = computed(() => step.value === 'drawing' ? 'result' : step.value)
const reelStyle = computed(() => ({ '--roulette-distance': `${Math.max(0, rouletteTitles.value.length - 2) * 56}px` }))
const steps = computed<{ value: PickerStep; label: string; available: boolean; done: boolean }[]>(() => [
  { value: 'category', label: 'Категория', available: true, done: step.value !== 'category' },
  { value: 'genres', label: 'Жанры', available: step.value !== 'category', done: step.value === 'result' || step.value === 'drawing' },
  { value: 'result', label: 'Твой план', available: step.value === 'result', done: false },
])
const genreHeading = computed(() => availableGenres.value.length ? 'Какие жанры тебе подойдут?' : 'Можно сразу выбирать')
const genreDescription = computed(() => availableGenres.value.length
  ? `${categoryLabel.value}. Можно выбрать несколько — подойдёт любой из них.`
  : `${categoryLabel.value}. В этих планах жанры пока не указаны.`)
const resultKey = computed(() => `result-${result.value?.id}`)
const resultPhoto = computed(() => result.value ? getPrimaryPhoto(result.value) : undefined)
const resultCreator = computed(() => result.value?.author || result.value?.artist || result.value?.director)
const resultCategory = computed(() => result.value ? getEntryCategoryLabel(result.value) : '')
const resultGenre = computed(() => result.value?.type === 'theatre' ? theatreGenres.find(item => item.value === result.value?.theatreGenre)?.label : result.value?.genre)
async function focusHeading() { await nextTick(); stepHeading.value?.focus({ preventScroll: true }) }
function acceptResult() {
  if (accepting.value || pending.value || !result.value) return
  cancel()
  error.value = ''
  accepting.value = true
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  acceptanceTimer = setTimeout(() => modal.value?.requestClose(), reduced ? 650 : 950)
}
function rejectResult() {
  if (accepting.value || pending.value) return
  if (resultCount.value <= 1) {
    goTo('genres')
    error.value = 'Других вариантов по этим условиям пока нет. Измени категорию или жанры.'
    return
  }
  void pick()
}
function beforeClose() { clearTimeout(acceptanceTimer); cancel(); return true }
let observer: ResizeObserver | undefined
onMounted(() => {
  observer = new ResizeObserver(() => { stageHeight.value = stageContent.value?.getBoundingClientRect().height })
  if (stageContent.value) observer.observe(stageContent.value)
  void focusHeading()
})
onBeforeUnmount(() => { observer?.disconnect(); clearTimeout(acceptanceTimer) })
defineExpose({ close: () => modal.value?.requestClose() })
</script>

<style scoped lang="scss" src="@/styles/catalog/plan-picker-modal.scss"></style>
