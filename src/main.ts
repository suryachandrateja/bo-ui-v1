import { createApp } from 'vue'
import { createPinia } from 'pinia'

import App from './App.vue'
import { router } from './router'
import './design/base.css'
import './views/library/library.css'
import './views/data-platform/data-platform.css'
import './views/data-platform/rule-builder.css'

createApp(App).use(createPinia()).use(router).mount('#app')
