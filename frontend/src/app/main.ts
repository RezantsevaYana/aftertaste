import { createApp } from 'vue'
import { pinia } from '@/stores'
import AppRoot from '@/app/components/AppRoot.vue'
import '@vuepic/vue-datepicker/dist/main.css'
import 'lightgallery/css/lightgallery.css'
import 'lightgallery/css/lg-zoom.css'
import 'lightgallery/css/lg-thumbnail.css'
import '@/styles/main.scss'

const app = createApp(AppRoot)

app.use(pinia)
app.mount('#app')
