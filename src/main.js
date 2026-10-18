import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import ElementPlus from 'element-plus'
import 'element-plus/dist/index.css'
import * as ElementPlusIconsVue from '@element-plus/icons-vue'

const app = createApp(App)

// model-viewer（GLB 3D 预览 web component）：告诉 Vue 不要把它当组件解析
app.config.compilerOptions.isCustomElement = (tag) => tag === 'model-viewer'

// 全局错误兜底：避免单个组件运行时报错导致整页静默白屏（至少给出可见提示）
app.config.errorHandler = (err, _vm, info) => {
  console.error('[Vue Error]', info, err)
  const el = document.createElement('div')
  el.style.cssText =
    'position:fixed;left:50%;top:24px;transform:translateX(-50%);z-index:99999;' +
    'background:#fef0f0;border:1px solid #f56c6c;color:#f56c6c;' +
    'padding:10px 16px;border-radius:6px;font-size:13px;max-width:80vw;' +
    'box-shadow:0 2px 12px rgba(0,0,0,.12);white-space:pre-wrap;'
  el.textContent = '页面出现异常：' + (err && err.message ? err.message : err) +
    '\n请刷新页面重试；若反复出现请联系管理员。'
  document.body.appendChild(el)
  setTimeout(() => el.remove(), 8000)
}

// 注册所有图标
for (const [key, component] of Object.entries(ElementPlusIconsVue)) {
  app.component(key, component)
}

app.use(router)
app.use(ElementPlus)
app.mount('#app')
