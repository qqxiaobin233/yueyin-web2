import { createRouter, createWebHistory } from 'vue-router'
import Layout from '@/components/Layout.vue'
import Login from '@/views/Login.vue'
import RegionManagement from '@/views/RegionManagement.vue'
import AssetManagement from '@/views/AssetManagement.vue'
import AttractionImageManagement from '@/views/AttractionImageManagement.vue'
import CantoneseTestQuestionManagement from '@/views/CantoneseTestQuestionManagement.vue'
import GameQuestionImport from '@/views/GameQuestionImport.vue'
import GameSceneDialogImport from '@/views/GameSceneDialogImport.vue'
import AdminManagement from '@/views/AdminManagement.vue'
import { isAuthenticated } from '@/utils/auth'

const routes = [
  {
    path: '/login',
    name: 'Login',
    component: Login,
    meta: { guest: true }
  },
  {
    path: '/register',
    redirect: '/login'
  },
  {
    path: '/',
    component: Layout,
    meta: { requiresAuth: true },
    children: [
      {
        path: '',
        redirect: '/regions'
      },
      {
        path: '/regions',
        name: 'RegionManagement',
        component: RegionManagement
      },
      {
        path: '/assets',
        name: 'AssetManagement',
        component: AssetManagement
      },
      {
        path: '/attractions/images',
        name: 'AttractionImageManagement',
        component: AttractionImageManagement
      },
      {
        path: '/cantonese-test/questions',
        name: 'CantoneseTestQuestionManagement',
        component: CantoneseTestQuestionManagement
      },
      {
        path: '/game/questions/import',
        name: 'GameQuestionImport',
        component: GameQuestionImport
      },
      {
        path: '/game/scene-dialog/import',
        name: 'GameSceneDialogImport',
        component: GameSceneDialogImport
      },
      {
        path: '/admins',
        name: 'AdminManagement',
        component: AdminManagement
      }
    ]
  }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

router.beforeEach((to, from, next) => {
  const loggedIn = isAuthenticated()

  if (to.matched.some((record) => record.meta.requiresAuth) && !loggedIn) {
    next({
      path: '/login',
      query: { redirect: to.fullPath }
    })
    return
  }

  if (to.matched.some((record) => record.meta.guest) && loggedIn) {
    next('/regions')
    return
  }

  next()
})

export default router
