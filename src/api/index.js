import axios from 'axios'
import {
  clearAuth,
  getAccessToken,
  getRefreshToken,
  normalizeAuthPayload,
  setTokens
} from '@/utils/auth'

/**
 * 接口基址（按 Vite 构建模式自动切换，无需手动改代码）：
 * - npm run dev   → 读 .env.development：`/api`
 *                   走 vite.config.js 代理转发到 http://localhost:8080（本地后端）
 * - npm run build → 读 .env.production：`https://api-yueyin.qqxiaobin.top/api`
 *                   打包产物直连线上后端，部署到服务器即可用
 * - npm run dev:remote → 读 .env.remote：本地开发也能直连线上后端
 * 想临时覆盖：命令行前置 VITE_API_BASE_URL=xxx
 */
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api'
console.log(`[API配置] baseURL=${API_BASE_URL}`)

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000
})

// 刷新专用客户端：不走下面的业务拦截器，避免死循环
const refreshClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000
})

let isRefreshing = false
let refreshWaitQueue = []

const AUTH_PUBLIC = ['/admin/login', '/admin/refresh', '/admin/logout']

const isPublicAuth = (url = '') => AUTH_PUBLIC.some((p) => String(url).includes(p))

const setBearer = (headers, accessToken) => {
  if (!headers || !accessToken) return
  const value = `Bearer ${accessToken}`
  if (typeof headers.set === 'function') headers.set('Authorization', value)
  else headers.Authorization = value
}

const flushQueue = (error, token = '') => {
  refreshWaitQueue.forEach(({ resolve, reject }) => (error ? reject(error) : resolve(token)))
  refreshWaitQueue = []
}

const goLogin = () => {
  clearAuth()
  const path = `${window.location.pathname}${window.location.search}`
  if (!path.startsWith('/login')) {
    window.location.href = `/login?redirect=${encodeURIComponent(path || '/regions')}`
  }
}

/** POST /admin/refresh —— 管理员双 Token 续期 */
const doRefresh = async () => {
  const refreshToken = getRefreshToken()
  if (!refreshToken) throw new Error('缺少 refreshToken')

  const { data: payload } = await refreshClient.post('/admin/refresh', { refreshToken })
  if (payload && typeof payload.code !== 'undefined' && payload.code !== 200) {
    throw new Error(payload.message || '刷新失败')
  }

  const { accessToken, refreshToken: nextRefresh, user } = normalizeAuthPayload(payload)
  if (!accessToken) throw new Error('刷新未返回 accessToken')

  setTokens({
    accessToken,
    refreshToken: nextRefresh || refreshToken,
    user
  })
  return accessToken
}

/** 并发 401 共用一次 refresh */
const enqueueRefresh = () => {
  if (isRefreshing) {
    return new Promise((resolve, reject) => refreshWaitQueue.push({ resolve, reject }))
  }
  isRefreshing = true
  return doRefresh()
    .then((token) => {
      flushQueue(null, token)
      return token
    })
    .catch((err) => {
      flushQueue(err)
      throw err
    })
    .finally(() => {
      isRefreshing = false
    })
}

const on401 = async (originalRequest) => {
  if (!originalRequest || isPublicAuth(originalRequest.url) || originalRequest._retry) {
    goLogin()
    return Promise.reject(new Error('未授权'))
  }
  if (!getRefreshToken()) {
    goLogin()
    return Promise.reject(new Error('未登录'))
  }

  originalRequest._retry = true
  try {
    const accessToken = await enqueueRefresh()
    originalRequest.headers = originalRequest.headers || {}
    setBearer(originalRequest.headers, accessToken)
    return api(originalRequest)
  } catch (e) {
    goLogin()
    return Promise.reject(e)
  }
}

/**
 * 1) 请求拦截器：业务请求自动加 Authorization: Bearer ${accessToken}
 */
api.interceptors.request.use(
  (config) => {
    config.headers = config.headers || {}

    if (config.data instanceof FormData) {
      if (typeof config.headers.delete === 'function') config.headers.delete('Content-Type')
      else delete config.headers['Content-Type']
    } else if (!config.headers['Content-Type'] && !(config.headers.get && config.headers.get('Content-Type'))) {
      if (typeof config.headers.set === 'function') config.headers.set('Content-Type', 'application/json')
      else config.headers['Content-Type'] = 'application/json'
    }

    if (!isPublicAuth(config.url)) {
      setBearer(config.headers, getAccessToken())
    }
    return config
  },
  (error) => Promise.reject(error)
)

/**
 * 2) 响应拦截器：401 → refreshToken 换新 accessToken → 更新本地 → 重试原请求
 */
api.interceptors.response.use(
  (response) => {
    const payload = response.data
    if (payload && Number(payload.code) === 401 && response.config && !response.config._biz401) {
      response.config._biz401 = true
      return on401(response.config)
    }
    return payload
  },
  (error) => {
    if (error.response?.status === 401) return on401(error.config)
    const data = error.response?.data
    if (data && (data.message || data.msg)) {
      const err = new Error(data.message || data.msg)
      err.response = error.response
      return Promise.reject(err)
    }
    return Promise.reject(error)
  }
)

export const adminAuthApi = {
  login(data) {
    return api.post('/admin/login', data)
  },
  refresh(data) {
    return api.post('/admin/refresh', data)
  },
  logout() {
    return api.post('/admin/logout')
  }
}

export const adminManageApi = {
  list() {
    return api.get('/admin/list')
  },
  create(data) {
    return api.post('/admin', data)
  },
  update(id, data) {
    return api.put(`/admin/${id}`, data)
  },
  remove(id) {
    return api.delete(`/admin/${id}`)
  }
}

/** @deprecated 管理后台请使用 adminAuthApi */
export const authApi = adminAuthApi

// 地区管理API
export const regionApi = {
  getRegions() {
    return api.get('/regions')
  },

  createRegion(data) {
    return api.post('/regions', data)
  },

  getRegionDetail(id) {
    return api.get(`/regions/${id}/detail`)
  },

  updateRegionBasic(id, data) {
    return api.put(`/regions/${id}`, data)
  },

  updateRegionDetail(id, data) {
    return api.put(`/regions/${id}/detail`, data)
  },

  deleteRegion(id) {
    return api.delete(`/regions/${id}`)
  },

  getRegionGuide(region) {
    return api.get(`/regions/${region}/guide`)
  }
}

// 对话管理API
export const chatApi = {
  sendMessage(data) {
    return api.post('/chat/send', data)
  },

  analyzePronunciation(data) {
    return api.post('/chat/pronunciation/analyze', data)
  },

  getChatHistory(params) {
    return api.get('/chat/history', { params })
  }
}

// 用户管理API
export const userApi = {
  getChatLimit(userId) {
    return api.get('/user/chat-limit', { params: { userId } })
  },

  updateChatCount(data) {
    return api.post('/user/update-chat-count', data)
  },

  getUserList(params) {
    return api.get('/user/list', { params })
  },

  getUserDetail(id) {
    return api.get(`/user/${id}`)
  },

  updateUser(id, data) {
    return api.put(`/user/${id}`, data)
  },

  resetChatCount(id) {
    return api.post(`/user/${id}/reset-chat-count`)
  }
}

// 消息管理API
export const messageApi = {
  collectMessage(data) {
    return api.post('/messages/collect', data)
  },

  getCollectedMessages(params) {
    return api.get('/messages/collected', { params })
  }
}

// 文件上传API
export const uploadApi = {
  uploadImage(formData, userId = 'admin') {
    return api.post('/upload/image', formData, {
      params: { userId }
    })
  },

  uploadVoice(formData, userId = 'admin') {
    return api.post('/upload/voice', formData, {
      params: { userId }
    })
  }
}

// 资源图片管理API
export const assetApi = {
  uploadImage(formData) {
    return api.post('/assets/upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      }
    })
  },

  getImageList(params) {
    return api.get('/assets/images', { params })
  },

  getImageById(id) {
    return api.get(`/assets/images/${id}`)
  },

  deleteImage(id) {
    return api.delete(`/assets/images/${id}`)
  },

  batchDeleteImages(ids) {
    return api.delete('/assets/images/batch', { data: ids })
  },

  updateImage(id, params) {
    return api.put(`/assets/images/${id}`, null, {
      params: params
    })
  },

  replaceImage(id, formData) {
    return api.post(`/assets/images/${id}/replace`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      }
    })
  },

  // GLB 轻量化：贴图降采样 + 重编码（把 AI 生成的几十 MB 模型压到几 MB）
  optimizeGlb(id, maxTextureSize = 1024) {
    return api.post(`/assets/glb/${id}/optimize`, null, {
      params: { maxTextureSize }
    })
  }
}

// 热门景点-导游服务管理 API（网站「热门景点」模块内容）
export const attractionApi = {
  listGuides(params) {
    return api.get('/admin/attractions/guides', { params })
  },

  createGuide(data) {
    return api.post('/admin/attractions/guides', data)
  },

  updateGuide(id, data) {
    return api.put(`/admin/attractions/guides/${id}`, data)
  },

  deleteGuide(id) {
    return api.delete(`/admin/attractions/guides/${id}`)
  }
}

// GLB 展示配置 API（仅配置，不包含上传逻辑）
export const glbConfigApi = {
  getByAssetImageId(assetImageId) {
    return api.get('/assets/glb-config', { params: { assetImageId } })
  },

  saveByAssetImageId(assetImageId, data) {
    return api.put('/assets/glb-config', data, { params: { assetImageId } })
  },

  deleteByAssetImageId(assetImageId) {
    return api.delete('/assets/glb-config', { params: { assetImageId } })
  }
}

// AI 3D 模型生成 API（火山引擎 Doubao-Seed3D-2.0）
export const model3dApi = {
  /** 上传参考图到 OSS（不入资源库） */
  uploadReference(formData) {
    return api.post('/asset/model3d/upload-reference', formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      }
    })
  },

  /** 提交生成任务：{ referenceImageUrl, prompt, category, fileName, description } */
  generate(data) {
    return api.post('/asset/model3d/generate', data)
  },

  /** 查询任务进度 */
  getTask(taskId) {
    return api.get(`/asset/model3d/task/${taskId}`)
  },

  /** 最近任务列表 */
  recentTasks(limit = 10) {
    return api.get('/asset/model3d/tasks/recent', { params: { limit } })
  }
}

// 粤语测试题目管理API
export const cantoneseTestApi = {
  importQuestions(formData) {
    return api.post('/cantonese-test/questions/import', formData)
  },

  pageQuestions(params) {
    return api.get('/cantonese-test/questions/page', { params })
  },

  getQuestionDetail(id) {
    return api.get(`/cantonese-test/questions/${id}`)
  },

  updateQuestion(id, data) {
    return api.put(`/cantonese-test/questions/${id}`, data)
  },

  deleteQuestion(id) {
    return api.delete(`/cantonese-test/questions/${id}`)
  },

  batchDeleteQuestions(ids) {
    return api.delete('/cantonese-test/questions/batch', { data: ids })
  },

  batchGenerateListeningAudio(params) {
    return api.post('/cantonese-test/audio/tts/batch', null, { params })
  },

  regenerateListeningAudio(params) {
    return api.post('/cantonese-test/audio/tts/batch', null, { params: { ...(params || {}), force: true, onlyMissing: false } })
  },

  /** 异步批量生成（按筛选）：立即返回 { taskId }，需轮询进度 */
  batchGenerateListeningAudioAsync(params, config) {
    return api.post('/cantonese-test/audio/tts/batch-async', null, { params, ...(config || {}) })
  },

  /** 异步批量生成（按勾选）：立即返回 { taskId }，需轮询进度 */
  batchGenerateListeningAudioByIdsAsync(data, config) {
    return api.post('/cantonese-test/audio/tts/by-ids-async', {
      ids: (data && data.ids) || [],
      onlyMissing: data && typeof data.onlyMissing === 'boolean' ? data.onlyMissing : true,
      force: data && typeof data.force === 'boolean' ? data.force : false
    }, config || {})
  },

  /** 同步批量生成（按勾选） */
  batchGenerateListeningAudioByIds(data) {
    return api.post('/cantonese-test/audio/tts/by-ids', {
      ids: (data && data.ids) || [],
      onlyMissing: data && typeof data.onlyMissing === 'boolean' ? data.onlyMissing : true,
      force: data && typeof data.force === 'boolean' ? data.force : false
    })
  }
}

// 粤趣学习（游戏化模块）管理端API
export const gameAdminApi = {
  listScenes() {
    return api.get('/game/admin/scenes')
  },

  pageGameQuestions(params) {
    return api.get('/game/admin/questions/page', { params })
  },

  pageSceneDialogs(params) {
    return api.get('/game/admin/scene-dialog/page', { params })
  },

  importGameQuestions(formData) {
    return api.post('/game/admin/questions/import', formData)
  },

  updateQuestionImageUrls(params) {
    return api.post('/game/admin/questions/image-urls/update', null, { params })
  },

  batchGenerateGameQuestionAudio(params) {
    return api.post('/game/admin/questions/tts/batch', null, { params })
  },

  /** 异步批量生成（按筛选）：立即返回 { taskId }，需轮询进度 */
  batchGenerateGameQuestionAudioAsync(params, config) {
    return api.post('/game/admin/questions/tts/batch-async', null, { params, ...(config || {}) })
  },

  /** 异步批量生成（按勾选）：立即返回 { taskId }，需轮询进度 */
  batchGenerateGameQuestionAudioByIdsAsync(data, config) {
    return api.post('/game/admin/questions/tts/by-ids-async', {
      questionIds: (data && data.questionIds) || [],
      onlyMissing: data && typeof data.onlyMissing === 'boolean' ? data.onlyMissing : true,
      force: data && typeof data.force === 'boolean' ? data.force : false
    }, config || {})
  },

  /** 查询批量任务进度：taskId 为空时返回最近任务列表 */
  getTtsTaskStatus(taskId) {
    return api.get('/game/admin/tts/task/status', { params: taskId ? { taskId } : {} })
  },

  regenerateGameQuestionAudio(params) {
    return api.post('/game/admin/questions/tts/batch', null, { params: { ...(params || {}), force: true, onlyMissing: false } })
  },

  batchGenerateGameQuestionAudioByIds(params) {
    return api.post('/game/admin/questions/tts/by-ids', {
      questionIds: (params && params.questionIds) || [],
      onlyMissing: params && typeof params.onlyMissing === 'boolean' ? params.onlyMissing : true,
      force: params && typeof params.force === 'boolean' ? params.force : false
    })
  },

  regenerateGameQuestionAudioByIds(params) {
    return api.post('/game/admin/questions/tts/by-ids', {
      questionIds: (params && params.questionIds) || [],
      onlyMissing: false,
      force: true
    })
  },

  deleteGameQuestionsByIds(params) {
    return api.post('/game/admin/questions/delete/by-ids', {
      questionIds: (params && params.questionIds) || []
    })
  },

  importSceneDialogs(formData) {
    return api.post('/game/admin/scene-dialog/import', formData)
  },

  batchGenerateSceneDialogAudio(params) {
    return api.post('/game/admin/scene-dialog/tts/batch', null, { params })
  },

  /** 异步批量生成场景对话音频：立即返回 { taskId }，需轮询进度 */
  batchGenerateSceneDialogAudioAsync(params) {
    return api.post('/game/admin/scene-dialog/tts/batch-async', null, { params })
  },

  /** 异步批量生成（按勾选）：立即返回 { taskId }，需轮询进度 */
  batchGenerateSceneDialogAudioByIdsAsync(data, config) {
    return api.post('/game/admin/scene-dialog/tts/by-ids-async', {
      dialogIds: (data && data.dialogIds) || [],
      onlyMissing: data && typeof data.onlyMissing === 'boolean' ? data.onlyMissing : true,
      force: data && typeof data.force === 'boolean' ? data.force : false
    }, config || {})
  },

  /** 同步批量生成（按勾选） */
  batchGenerateSceneDialogAudioByIds(data) {
    return api.post('/game/admin/scene-dialog/tts/by-ids', {
      dialogIds: (data && data.dialogIds) || [],
      onlyMissing: data && typeof data.onlyMissing === 'boolean' ? data.onlyMissing : true,
      force: data && typeof data.force === 'boolean' ? data.force : false
    })
  },

  regenerateSceneDialogAudio(params) {
    return api.post('/game/admin/scene-dialog/tts/batch', null, { params: { ...(params || {}), force: true, onlyMissing: false } })
  },

  deleteSceneDialogsByIds(params) {
    return api.post('/game/admin/scene-dialog/delete/by-ids', {
      dialogIds: (params && params.dialogIds) || []
    })
  }
}

export default api
