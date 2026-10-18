import { computed, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { gameAdminApi } from '@/api'

const STORAGE_KEY = 'yueyin_running_tts_task'

/**
 * 批量 TTS 任务进度管理（组合式）。
 * 用于「发起异步任务 → 轮询进度 → 展示进度条 → 完成后刷新列表」的通用流程。
 *
 * @param {Function} onFinished 任务结束后的回调（通常是重新加载表格）
 */
export function useTtsTask(onFinished) {
  const taskDialogVisible = ref(false)
  const taskProgress = reactive({
    taskId: '',
    title: '',
    status: 'RUNNING',
    total: 0,
    processed: 0,
    successCount: 0,
    failCount: 0,
    percent: 0,
    currentItem: '',
    errors: [],
    costMs: 0,
    message: ''
  })

  const taskRunning = computed(() => taskProgress.status === 'RUNNING')

  let pollTimer = null

  const applySnapshot = (data) => {
    if (!data) return
    taskProgress.taskId = data.taskId || taskProgress.taskId
    taskProgress.title = data.title || taskProgress.title
    taskProgress.status = data.status || 'RUNNING'
    taskProgress.total = data.total || 0
    taskProgress.processed = data.processed || 0
    taskProgress.successCount = data.successCount || 0
    taskProgress.failCount = data.failCount || 0
    taskProgress.percent = data.percent || 0
    taskProgress.currentItem = data.currentItem || ''
    taskProgress.errors = Array.isArray(data.errors) ? data.errors : []
    taskProgress.costMs = data.costMs || 0
    taskProgress.message = data.message || ''
  }

  const reset = (init) => {
    Object.assign(taskProgress, {
      taskId: '',
      title: '',
      status: 'RUNNING',
      total: 0,
      processed: 0,
      successCount: 0,
      failCount: 0,
      percent: 0,
      currentItem: '',
      errors: [],
      costMs: 0,
      message: '',
      ...(init || {})
    })
  }

  const stopPolling = () => {
    if (pollTimer) {
      clearInterval(pollTimer)
      pollTimer = null
    }
  }

  const startPolling = (taskId) => {
    stopPolling()
    localStorage.setItem(STORAGE_KEY, taskId)
    const tick = async () => {
      try {
        const res = await gameAdminApi.getTtsTaskStatus(taskId)
        if (res?.code !== 200) return
        applySnapshot(res.data)
        if (taskProgress.status !== 'RUNNING') {
          stopPolling()
          localStorage.removeItem(STORAGE_KEY)
          if (taskProgress.status === 'SUCCESS') {
            ElMessage.success(taskProgress.message || '生成完成')
          } else {
            ElMessage.error(taskProgress.message || '生成失败')
          }
          if (typeof onFinished === 'function') await onFinished()
        }
      } catch (e) {
        // 轮询期间网络抖动忽略，等待下一次
      }
    }
    tick()
    pollTimer = setInterval(tick, 1200)
  }

  /**
   * 发起异步任务并开始轮询。
   * @param {Function} asyncCall 返回 Promise<res> 的异步接口调用
   * @param {Object} loadingRef   可选的按钮 loading ref
   */
  const runTask = async (asyncCall, loadingRef) => {
    reset({ status: 'RUNNING' })
    taskDialogVisible.value = true
    if (loadingRef) loadingRef.value = true
    try {
      const res = await asyncCall()
      if (res?.code !== 200) throw new Error(res?.message || '发起生成失败')
      const data = res.data || {}
      applySnapshot(data)

      // 无需生成 / 立即失败的情况
      if (data.status && data.status !== 'RUNNING') {
        localStorage.removeItem(STORAGE_KEY)
        if (data.status === 'SUCCESS') ElMessage.success(data.message || '无需生成')
        else ElMessage.error(data.message || '发起失败')
        if (typeof onFinished === 'function') await onFinished()
        return
      }
      if (!data.taskId) throw new Error('未返回任务ID')
      startPolling(data.taskId)
    } catch (e) {
      ElMessage.error(e.message || '发起生成失败')
      taskProgress.status = 'FAILED'
      taskProgress.message = e.message || '发起生成失败'
    } finally {
      if (loadingRef) loadingRef.value = false
    }
  }

  const closeDialog = () => {
    taskDialogVisible.value = false
  }

  /** 页面刷新后若仍有任务在跑，自动恢复进度展示 */
  const restore = async () => {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (!saved) return
    try {
      const res = await gameAdminApi.getTtsTaskStatus(saved)
      if (res?.code !== 200) {
        localStorage.removeItem(STORAGE_KEY)
        return
      }
      const data = res.data
      if (!data || data.status !== 'RUNNING') {
        localStorage.removeItem(STORAGE_KEY)
        return
      }
      applySnapshot(data)
      taskDialogVisible.value = true
      startPolling(saved)
    } catch (e) {
      localStorage.removeItem(STORAGE_KEY)
    }
  }

  return {
    taskDialogVisible,
    taskProgress,
    taskRunning,
    runTask,
    closeDialog,
    restore,
    stopPolling
  }
}
