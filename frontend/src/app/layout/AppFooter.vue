<template>
  <footer class="site-footer">
    <div class="site-footer__inner">
    <span>Можно не соглашаться с критиками</span>
    <nav aria-label="Документы и приложение">
      <button v-if="pwa.available" type="button" @click="pwa.openGuide">Установить приложение</button>
      <a href="/legal/privacy" target="_blank" rel="noopener"
        >Конфиденциальность</a
      ><a href="/legal/terms" target="_blank" rel="noopener">Условия</a
      ><a href="/legal/cookies" target="_blank" rel="noopener">Cookie</a>
    </nav>
    </div>
  </footer>
</template>

<script setup lang="ts">
import { usePwaStore } from '@/stores/pwa'
const pwa = usePwaStore()
</script>

<style scoped lang="scss" src="@/styles/layout/app-footer.scss"></style>
