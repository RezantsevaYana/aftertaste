<template>
  <section class="onboarding-page" aria-labelledby="onboarding-title">
    <p class="onboarding-mobile-step">{{ steps[step] }}<span>Шаг {{ step + 1 }} из {{ steps.length }}</span></p>
    <nav class="onboarding-progress" :style="{ '--step-gaps': steps.length - 1 }" aria-label="Знакомство с сервисом">
      <button v-for="(label, index) in steps" :key="label" type="button" :class="{ 'is-complete': index < step }" :aria-label="`${label}, шаг ${index + 1} из ${steps.length}`" :aria-current="step === index ? 'step' : undefined" :disabled="blocked || index > step" @click="changeStep(index)">
        <span class="step-mark"><BaseIcon v-if="index < step" icon="lucide:check" /><template v-else>{{ index + 1 }}</template></span><span class="step-label">{{ label }}</span>
      </button>
    </nav>
    <div class="onboarding-stage" :class="{ 'onboarding-stage--single': step === 1 || step === 3 }">
      <template v-if="step === 0">
        <div class="onboarding-story">
          <h1 id="onboarding-title" ref="heading" tabindex="-1">Всё, что хочется <em>запомнить</em></h1>
          <p class="lead">Книги, фильмы, музыка: что уже было и что в планах, всё в одном месте.</p>
          <nav v-sliding-tabs class="onboarding-tabs" aria-label="Пример записи">
            <button v-for="item in sections" :key="item.value" type="button" :aria-current="section === item.value ? 'page' : undefined" @click="section = item.value">{{ item.label }}</button>
          </nav>
          <Transition name="onboarding-example" mode="out-in"><p :key="section" class="explanation">{{ sectionDescription }}</p></Transition>
        </div>
        <Transition name="onboarding-example" mode="out-in"><OnboardingExample :key="section" :section="section" /></Transition>
      </template>
      <div v-else-if="step === 1" class="onboarding-categories">
        <h1 id="onboarding-title" ref="heading" tabindex="-1">Что тебе интересно?</h1>
        <p class="lead">Выбери категории для своей коллекции.</p>
        <div class="category-options" role="group" aria-label="Часто используемые категории" :aria-describedby="categoryError ? 'onboarding-category-error' : undefined">
          <SelectionTag v-for="category in offeredCategories" :key="category.key" :selected="selected.includes(category.key)" :disabled="blocked" @toggle="toggleCategory(category.key)">{{ category.name }}</SelectionTag>
          <SelectionTag v-for="category in customCategories" :key="category.key" :selected="category.enabled" :disabled="blocked || preferences.saving" @toggle="toggleCustomCategory(category)">{{ category.name }}</SelectionTag>
          <SelectionTag v-if="!customOpen" add :disabled="blocked" @toggle="openCustomCategory">Своя категория</SelectionTag>
        </div>
        <SmoothReveal :show="customOpen">
        <form class="custom-category" novalidate @submit.prevent="addCustomCategory">
          <BaseInput id="onboarding-custom-category" v-model="customName" label="Название своей категории" :error="customError" :disabled="customSaving" autocomplete="off" />
          <BaseButton type="submit" :loading="customSaving" loading-label="Добавляем…">Добавить</BaseButton>
          <IconButton icon="lucide:x" label="Отменить" size="compact" :disabled="customSaving" @click="closeCustomCategory" />
        </form>
        </SmoothReveal>
        <div class="category-feedback" :class="{ 'category-feedback--error': categoryError }"><p role="status">Выбрано: {{ selectedCount }}</p><p v-if="categoryError" id="onboarding-category-error" role="alert">{{ categoryError }}</p></div>
        <aside class="categories-later"><strong>Не нашлось нужного?</strong><p>Добавь свою категорию — например, настолки или комиксы. Потом её можно переименовать или удалить в личном кабинете.</p></aside>
      </div>
      <template v-else-if="step === 2">
        <div class="onboarding-story">
          <h1 id="onboarding-title" ref="heading" tabindex="-1">Делись с <em>друзьями</em></h1>
          <p class="lead">Советуй то, что понравилось, и смотри, что советуют тебе.</p>
          <p class="explanation">Смотрели вместе? Отметь друга в «С кем» — у друга появится приглашение добавить запись со своей оценкой.</p>
          <aside class="privacy-later"><strong>{{ preferences.audience.who }} видят твои планы и рецензии.</strong><p>Так проще советовать и выбирать вместе. Скрыть можно в профиле, в разделе «Приватность»: планы — целиком, рецензии — по категориям. Рецензию отдельной записи можно закрыть прямо в ней.</p></aside>
        </div>
        <div class="onboarding-friends">
          <p class="sample-label">Пример уведомлений</p><EntryImage type="album" />
          <article v-for="notification in notifications" :key="notification.name" class="example-notification"><UserAvatar :first-name="notification.name" /><div><strong>{{ notification.title }}</strong><p>{{ notification.description }}</p></div></article>
        </div>
      </template>
      <div v-else class="onboarding-first-entry">
        <h1 id="onboarding-title" ref="heading" tabindex="-1">С чего начнём?</h1>
        <p class="lead">Сохрани недавнее впечатление или идею на потом.</p>
        <div v-if="savedEntry" class="first-entry-saved">
          <BaseIcon icon="lucide:check" />
          <p role="status">«{{ savedEntry.title }}» {{ savedEntry.status === 'plan' ? 'добавлено в планы' : 'сохранено в коллекции' }}</p>
          <BaseButton :loading="finishing" :disabled="blocked" @click="emit('finish', savedEntry.status)">В коллекцию<BaseIcon icon="lucide:arrow-right" /></BaseButton>
        </div>
        <div v-else class="first-entry-choices">
          <button v-for="choice in firstChoices" :key="choice.status" type="button" :disabled="blocked" @click="startFirstEntry(choice.status)"><EntryImage :type="choice.image" /><span><strong>{{ choice.title }}</strong><span>{{ choice.description }}</span></span><BaseIcon icon="lucide:arrow-right" /></button>
        </div>
        
        <aside class="onboarding-random"><div><strong>Не знаешь, что выбрать?</strong><p>В «Планах» есть «Выбрать за меня»: случайный выбор из твоих записей по категории и жанрам.</p></div><BaseButton variant="secondary" size="compact" :disabled="blocked" :loading="randomBusy" loading-label="Выбираем…" @click="tryRandom">{{ randomTitle ? 'Выбрать ещё раз' : 'Посмотреть пример' }}<BaseIcon icon="lucide:shuffle" /></BaseButton><p v-if="randomTitle" class="random-result" role="status">Например: «{{ randomTitle }}». Это демонстрация — в твоей коллекции появятся только твои записи.</p></aside>
      </div>
    </div>
    <p v-if="error" class="onboarding-error" role="alert">{{ error }}</p>
    <footer class="onboarding-actions" :class="{ 'onboarding-actions--last': step === 3 }">
      <div class="onboarding-back"><BaseButton v-if="step > 0 && !savedEntry" variant="text" size="compact" :disabled="blocked" @click="changeStep(step - 1)">Назад</BaseButton><span class="step-count">{{ step + 1 }} из {{ steps.length }}</span></div>
      <div class="onboarding-forward"><BaseButton class="onboarding-skip" variant="text" size="compact" :disabled="blocked" @click="skip">{{ skipLabel }}</BaseButton><BaseButton v-if="step < 3" class="onboarding-next" size="compact" :disabled="blocked" :loading="saving" loading-label="Сохраняем…" @click="next">{{ nextLabel }}<BaseIcon icon="lucide:arrow-right" /></BaseButton><span v-else-if="finishing" class="onboarding-status" role="status">Открываем коллекцию…</span></div>
    </footer>
    <EntryFormModal v-if="formOpen" :initial-status="formStatus" :initial-type="firstEntryType" :initial-custom-category-id="firstCustomCategoryId" :saving="formSaving" :save-error="formError" @close="formOpen = false" @save="saveFirstEntry" />
  </section>
</template>

<script setup lang="ts">
import { createId } from '@/shared/lib/uuid'
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import { EntryImage, getTypeForCategory, type Entry, type EntryDraft, type CatalogCategory, type ContentType, type EntryStatus } from '@/entities/entry'
import BaseButton from '@/shared/ui/buttons/BaseButton.vue'
import SelectionTag from '@/shared/ui/buttons/SelectionTag.vue'
import BaseIcon from '@/shared/ui/icons/BaseIcon.vue'
import BaseInput from '@/shared/ui/form/BaseInput.vue'
import IconButton from '@/shared/ui/buttons/IconButton.vue'
import SmoothReveal from '@/shared/ui/motion/SmoothReveal.vue'
import useVuelidate from '@vuelidate/core'
import { required, maxLength } from '@vuelidate/validators'
import type { AccountCategory } from '@/api/account'
import UserAvatar from '@/shared/ui/avatar/UserAvatar.vue'
import { vSlidingTabs } from '@/shared/directives/sliding-tabs'
import { usePreferencesStore } from '@/stores/preferences'
import { EntryFormModal } from '@/features/entry-form'
import { createEntry } from '@/api/catalog'
import { dismissModal } from '@/shared/lib/modal'
import OnboardingExample from '@/pages/onboarding/components/OnboardingExample.vue'

const props = defineProps<{
  finishing: boolean
  error: string
  replay: boolean
}>()
const emit = defineEmits<{
  finish: [status?: EntryStatus]
}>()
const preferences = usePreferencesStore()
const steps = ['Коллекция', 'Категории', 'Друзья', 'Начнём']
const step = ref(0)
const section = ref<EntryStatus>('done')
const heading = ref<HTMLHeadingElement>()
const moving = ref(false)
const saving = ref(false)
const categoryError = ref('')
const attemptedCategories = ref(false)
const offeredCategories = computed(() => preferences.categories.filter(category => !category.custom))
const selected = ref<CatalogCategory[]>(props.replay ? offeredCategories.value.filter(category => category.enabled).map(category => category.key) : [])
const categoriesSaved = ref(false)
// Свои категории создаются сразу на сервере и включены; выбор переключает их отдельно.
const customCategories = computed(() => preferences.categories.filter(category => category.custom))
const selectedCount = computed(() => selected.value.length + customCategories.value.filter(category => category.enabled).length)
const customOpen = ref(false)
const customName = ref('')
const customSaving = ref(false)
const customAttempted = ref(false)
const customServerError = ref('')
const customV$ = useVuelidate({ name: { required, maxLength: maxLength(60) } }, { name: customName })
const customError = computed(() => customServerError.value || (customAttempted.value && customV$.value.name.$invalid ? 'Укажи название, до 60 символов' : ''))
async function openCustomCategory() {
  if (blocked.value) return
  customOpen.value = true
  await nextTick()
  document.getElementById('onboarding-custom-category')?.focus()
}
function closeCustomCategory() {
  customOpen.value = false
  customName.value = ''
  customAttempted.value = false
  customServerError.value = ''
  customV$.value.$reset()
}
async function addCustomCategory() {
  if (customSaving.value || preferences.saving) return
  customAttempted.value = true
  customServerError.value = ''
  if (!await customV$.value.$validate()) { document.getElementById('onboarding-custom-category')?.focus(); return }
  customSaving.value = true
  try {
    await preferences.addCategory(customName.value.trim())
    closeCustomCategory()
    categoryError.value = ''
  } catch (cause) {
    customServerError.value = cause instanceof Error ? cause.message : 'Не удалось добавить категорию'
  } finally { customSaving.value = false }
}
async function toggleCustomCategory(category: AccountCategory) {
  if (blocked.value) return
  try { await preferences.setCategoryEnabled(category.key, !category.enabled) }
  catch { categoryError.value = 'Не удалось сохранить выбор. Попробуй снова.' }
}
const formOpen = ref(false)
const formStatus = ref<EntryStatus>('done')
const formSaving = ref(false)
const formError = ref('')
const savedEntry = ref<Entry>()
let firstEntryId = ''
const firstCategory = computed(() => preferences.enabledCategories[0]?.key ?? 'book')
const firstEntryType = computed(() => getTypeForCategory(firstCategory.value))
const firstCustomCategoryId = computed(() => firstCategory.value.startsWith('custom:') ? firstCategory.value.slice(7) : undefined)
async function saveFirstEntry(draft: EntryDraft) {
  if (formSaving.value || savedEntry.value) return
  formSaving.value = true
  formError.value = ''
  try {
    savedEntry.value = await createEntry({ ...draft, id: firstEntryId })
    await dismissModal(document.querySelector<HTMLDialogElement>('dialog:has(.entry-form)'))
    formOpen.value = false
    emit('finish', savedEntry.value.status)
  } catch (cause) {
    formError.value = `${cause instanceof Error ? cause.message : 'Не удалось сохранить запись.'} Заполненные поля остались в форме.`
  } finally { formSaving.value = false }
}
const blocked = computed(() => moving.value || saving.value || props.finishing || formSaving.value || formOpen.value || customSaving.value)
const sections: { value: EntryStatus; label: string }[] = [{ value: 'done', label: 'Впечатления' }, { value: 'plan', label: 'Планы' }]
const sectionDescription = computed(() => section.value === 'done' ? 'Ставь оценки, оставляй отзывы и фото — чтобы вспомнить, как это было.' : 'Складывай сюда всё, что советуют и что попалось на глаза. Потом будет из чего выбрать.')
const skipLabel = computed(() => step.value === 1 ? 'Настрою позже' : 'Сразу в коллекцию')
const nextLabel = computed(() => step.value === 1 ? 'Сохранить выбор' : step.value === 2 ? 'Начать коллекцию' : 'Выбрать категории')
const notifications = [
  { name: 'Маша', title: 'Маша советует тебе «Патерсон»', description: 'Можно добавить в свои планы.' },
  { name: 'Саша', title: 'Саша: отметка «С кем»', description: 'Добавь общее впечатление со своей оценкой.' },
]
const firstChoices: { status: EntryStatus; image: ContentType; title: string; description: string }[] = [
  { status: 'done', image: 'book', title: 'Сохранить впечатление', description: 'Уже было, есть что сказать.' },
  { status: 'plan', image: 'album', title: 'Добавить в планы', description: 'Ещё не было, но хочется.' },
]
async function changeStep(destination: number) {
  if (blocked.value || destination === step.value) return
  moving.value = true
  try {
    step.value = destination
    await nextTick()
    heading.value?.focus({ preventScroll: true })
    if (heading.value && heading.value.getBoundingClientRect().top < 0) window.scrollTo({ top: 0, behavior: 'instant' })
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      await heading.value?.closest('.onboarding-stage')?.animate(
        [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'translateY(0)' }],
        { duration: 280, easing: 'cubic-bezier(.16, 1, .3, 1)' },
      ).finished
    }
  } finally { moving.value = false }
}
function toggleCategory(key: CatalogCategory) {
  if (blocked.value) return
  selected.value = selected.value.includes(key) ? selected.value.filter(value => value !== key) : [...selected.value, key]
  categoriesSaved.value = false
  categoryError.value = attemptedCategories.value && !selectedCount.value ? 'Выбери категорию или настрой позже.' : ''
}
async function next() {
  if (blocked.value) return
  if (step.value === 1) {
    attemptedCategories.value = true
    if (!selectedCount.value) { categoryError.value = 'Выбери категорию или настрой позже.'; return }
    // Встроенные категории сохраняются списком; если выбраны только свои — список не трогаем.
    if (!categoriesSaved.value && selected.value.length) {
      saving.value = true
      categoryError.value = ''
      try { await preferences.saveCategorySelection(selected.value); categoriesSaved.value = true }
      catch { categoryError.value = 'Не удалось сохранить выбор. Попробуй снова.'; return }
      finally { saving.value = false }
    }
  }
  await changeStep(step.value + 1)
}
function skip() {
  if (blocked.value) return
  if (step.value === 1) void changeStep(2)
  else emit('finish', savedEntry.value?.status)
}
function startFirstEntry(status: EntryStatus) {
  if (blocked.value) return
  if (!preferences.enabledCategories.length) {
    attemptedCategories.value = true
    categoryError.value = 'Чтобы добавить запись, сначала выбери хотя бы одну категорию.'
    void changeStep(1)
    return
  }
  formStatus.value = status
  formError.value = ''
  firstEntryId = createId()
  formOpen.value = true
}
const randomTitle = ref('')
const randomBusy = ref(false)
const randomExamples = ['Патерсон', 'Идеальные дни', 'Отель «Гранд Будапешт»']
let randomTimer: ReturnType<typeof setTimeout> | undefined
function tryRandom() {
  if (randomBusy.value || blocked.value) return
  randomBusy.value = true
  const reveal = () => {
    const candidates = randomExamples.filter(title => title !== randomTitle.value)
    randomTitle.value = candidates[Math.floor(Math.random() * candidates.length)] ?? ''
    randomBusy.value = false
  }
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) reveal()
  else randomTimer = setTimeout(reveal, 500)
}
onBeforeUnmount(() => clearTimeout(randomTimer))
</script>

<style scoped lang="scss" src="@/styles/onboarding/onboarding-page.scss"></style>
