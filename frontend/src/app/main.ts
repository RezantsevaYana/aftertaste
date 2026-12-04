import { createApp } from 'vue'
import { pinia } from '@/stores'
import { usePwaStore } from '@/stores/pwa'
import AppRoot from '@/app/components/AppRoot.vue'
import '@vuepic/vue-datepicker/dist/main.css'
import 'lightgallery/css/lightgallery.css'
import 'lightgallery/css/lg-zoom.css'
import 'lightgallery/css/lg-thumbnail.css'
import '@/styles/main.scss'

const app = createApp(AppRoot)

app.use(pinia)
usePwaStore(pinia).initialize()
app.mount('#app')

// Installation support only: private API responses and photos are never cached here.
if (import.meta.env.PROD && 'serviceWorker' in navigator && window.isSecureContext) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(error => {
      console.warn('Aftertaste: не удалось зарегистрировать service worker', error)
    })
  })
}
