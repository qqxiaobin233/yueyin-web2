<template>
  <div class="game-scene-dialog-import">
    <el-card class="toolbar-card">
      <div class="toolbar">
        <div class="toolbar-left">
          <el-upload
            :auto-upload="false"
            :show-file-list="false"
            accept=".xlsx,.xls"
            :on-change="handleFileChange"
          >
            <el-button type="primary" :loading="importing">上传.xlsx并导入</el-button>
          </el-upload>

          <el-dropdown trigger="click" @command="handleTtsCommand">
            <el-button type="success" :loading="ttsLoading">
              生成音频<el-icon class="el-icon--right"><arrow-down /></el-icon>
            </el-button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="missing_all">按筛选生成</el-dropdown-item>
                <el-dropdown-item command="missing_selected">按选择生成</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>

          <el-dropdown trigger="click" @command="handleRegenCommand">
            <el-button type="warning" :loading="regenLoading">
              重新生成音频<el-icon class="el-icon--right"><arrow-down /></el-icon>
            </el-button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="regen_all">按筛选生成</el-dropdown-item>
                <el-dropdown-item command="regen_selected">按选择生成</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>

          <el-button type="danger" :loading="deleteLoading" @click="handleDeleteSelected">删除选中</el-button>
        </div>

        <div class="toolbar-right">
          <el-select v-model="filters.sceneId" placeholder="场景" clearable class="toolbar-select" @change="handleFilterChange">
            <el-option
              v-for="s in scenes"
              :key="s.id"
              :label="`${s.sceneIndex || ''} ${s.title || ''}`.trim()"
              :value="s.id"
            />
          </el-select>

          <el-button @click="resetFilters">重置</el-button>
        </div>
      </div>
    </el-card>

    <el-card>
      <el-alert title="Excel表头要求：场景ID | 排序号 | 粤语 | 中文" type="info" show-icon :closable="false" />
      <el-alert
        title="导入策略：同一场景 + 同一排序号，若已存在则更新文本并清空音频URL（避免音频与文本不一致）。"
        type="warning"
        show-icon
        :closable="false"
        style="margin-top: 10px"
      />

      <div style="margin-top: 14px" v-if="lastImport.failCount">
        <el-table :data="lastImport.errors" border>
          <el-table-column type="index" label="#" width="60" />
          <el-table-column prop="msg" label="导入失败明细" />
        </el-table>
      </div>
    </el-card>

    <el-card style="margin-top: 16px">
      <el-table :data="tableData" v-loading="loading" border @selection-change="onSelectionChange">
        <el-table-column type="selection" width="55" />
        <el-table-column prop="id" label="ID" width="90" />
        <el-table-column prop="sceneId" label="场景ID" width="90" />
        <el-table-column prop="sortNo" label="排序号" width="80" />
        <el-table-column prop="yueText" label="粤语" min-width="260" show-overflow-tooltip />
        <el-table-column prop="zhText" label="中文" min-width="220" show-overflow-tooltip />
        <el-table-column label="音频" width="220">
          <template #default="scope">
            <div v-if="scope.row.audioOssUrl" class="audio-cell">
              <!-- key 绑定 URL：重新生成后 URL 变化会强制重建播放器，避免残留旧音频缓存 -->
              <audio :key="scope.row.audioOssUrl" class="audio-player" controls preload="none" :src="scope.row.audioOssUrl" />
              <div class="cell-links">
                <el-link type="primary" :href="scope.row.audioOssUrl" target="_blank" :underline="false">新窗口打开</el-link>
              </div>
            </div>
            <el-tag v-else type="info" size="small" effect="plain">未生成</el-tag>
          </template>
        </el-table-column>
      </el-table>

      <div class="pagination">
        <el-pagination
          :current-page="pagination.page"
          :page-size="pagination.pageSize"
          :page-sizes="[10, 20, 50]"
          layout="total, sizes, prev, pager, next"
          :total="pagination.total"
          @size-change="handlePageSizeChange"
          @current-change="handleCurrentPageChange"
        />
      </div>
    </el-card>

    <!-- 批量生成音频：实时进度（组件复用） -->
    <TtsTaskProgressDialog v-model="taskDialogVisible" :progress="taskProgress" />
  </div>
</template>

<script setup>
import { onMounted, onBeforeUnmount, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ArrowDown } from '@element-plus/icons-vue'
import * as XLSX from 'xlsx'
import { gameAdminApi } from '@/api'
import TtsTaskProgressDialog from '@/components/TtsTaskProgressDialog.vue'
import { useTtsTask } from '@/composables/useTtsTask'

const EXPECTED_HEADERS = ['场景ID', '排序号', '粤语', '中文']

const scenes = ref([])

const loading = ref(false)
const tableData = ref([])

const pagination = reactive({
  page: 1,
  pageSize: 10,
  total: 0
})

const importing = ref(false)
const ttsLoading = ref(false)
const regenLoading = ref(false)

// 批量 TTS 任务进度（异步 + 轮询）
// 注意：必须传惰性包装 () => loadTable()，直接传 loadTable 会因 const 的暂时性死区(TDZ)
// 在组件初始化阶段抛 ReferenceError，导致整个页面白屏。
const {
  taskDialogVisible,
  taskProgress,
  runTask,
  restore: restoreRunningTask,
  stopPolling
} = useTtsTask(() => loadTable())
const deleteLoading = ref(false)

const selectedRows = ref([])

const onSelectionChange = (rows) => {
  selectedRows.value = Array.isArray(rows) ? rows : []
}

const getSelectedDialogIds = () => {
  const rows = selectedRows.value || []
  return rows.map(r => r?.id).filter(Boolean)
}

const handleTtsCommand = cmd => {
  if (cmd === 'missing_all') return handleBatchTts()
  if (cmd === 'missing_selected') return handleSelectedBatchTts()
}

const handleRegenCommand = cmd => {
  if (cmd === 'regen_all') return handleRegenerateTts()
  if (cmd === 'regen_selected') return handleSelectedRegenerateTts()
}

const handleDeleteSelected = async () => {
  const ids = getSelectedDialogIds()
  if (!ids.length) {
    ElMessage.warning('请先勾选记录')
    return
  }
  try {
    await ElMessageBox.confirm(
      `确认删除选中的 ${ids.length} 条场景对话？`,
      '批量删除',
      { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' }
    )
  } catch (e) {
    return
  }
  deleteLoading.value = true
  try {
    const res = await gameAdminApi.deleteSceneDialogsByIds({ dialogIds: ids })
    if (res?.code !== 200) throw new Error(res?.message || '删除失败')
    ElMessage.success('删除成功')
    pagination.page = 1
    await loadTable()
  } catch (e) {
    ElMessage.error(e.message || '删除失败')
  } finally {
    deleteLoading.value = false
  }
}

const filters = reactive({
  sceneId: null
})

const lastImport = reactive({
  total: 0,
  successCount: 0,
  failCount: 0,
  errors: []
})

const normalizeHeader = input => {
  if (input === null || input === undefined) return ''
  let s = String(input)
  s = s.replace(/\uFEFF/g, '')
  s = s.replace(/\u200B/g, '')
  s = s.replace(/\u00A0/g, ' ')
  s = s.replace(/\u3000/g, ' ')
  s = s.trim()
  s = s.replace(/\s+/g, '')
  return s
}

const validateXlsxHeaders = async file => {
  const arrayBuffer = await file.arrayBuffer()
  const workbook = XLSX.read(arrayBuffer, { type: 'array', codepage: 936 })
  const sheetName = workbook.SheetNames[0]
  const sheet = workbook.Sheets[sheetName]
  const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, blankrows: false })
  const headerRow = rows?.[0] || []
  const headers = EXPECTED_HEADERS.map((_, idx) => (headerRow[idx] || '').toString())
  const expectedNormalized = EXPECTED_HEADERS.map(h => normalizeHeader(h))
  const actualNormalized = headers.map(h => normalizeHeader(h))
  const ok = JSON.stringify(actualNormalized) === JSON.stringify(expectedNormalized)
  return { ok, headers }
}

const loadScenes = async () => {
  try {
    const res = await gameAdminApi.listScenes()
    if (res?.code !== 200) throw new Error(res?.message || '获取场景失败')
    scenes.value = res.data || []
  } catch (e) {
    // ignore
  }
}

const resetFilters = () => {
  filters.sceneId = null
  pagination.page = 1
  loadTable()
}

const handleFilterChange = () => {
  pagination.page = 1
  loadTable()
}

const handlePageSizeChange = size => {
  pagination.pageSize = size
  pagination.page = 1
  loadTable()
}

const handleCurrentPageChange = page => {
  pagination.page = page
  loadTable()
}

const loadTable = async () => {
  loading.value = true
  try {
    const res = await gameAdminApi.pageSceneDialogs({
      page: pagination.page,
      pageSize: pagination.pageSize,
      sceneId: filters.sceneId || undefined
    })
    if (res?.code !== 200) throw new Error(res?.message || '查询失败')

    pagination.total = res.data?.total || 0
    tableData.value = res.data?.records || []
  } catch (e) {
    ElMessage.error(e.message || '查询失败')
  } finally {
    loading.value = false
  }
}

const handleFileChange = async uploadFile => {
  const file = uploadFile?.raw
  if (!file) return

  const lowerName = (file.name || '').toLowerCase()
  if (!(lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls'))) {
    ElMessage.warning('请上传.xlsx或.xls文件')
    return
  }

  importing.value = true
  lastImport.total = 0
  lastImport.successCount = 0
  lastImport.failCount = 0
  lastImport.errors = []

  try {
    const check = await validateXlsxHeaders(file)
    if (!check.ok) {
      const actual = (check.headers || []).join(' | ')
      try {
        await ElMessageBox.confirm(
          `表头校验未通过。\n\n要求表头：\n${EXPECTED_HEADERS.join(' | ')}\n\n实际读取到的表头：\n${actual}\n\n你可以选择“继续导入”，由后端进行最终校验。`,
          '表头校验提示',
          { confirmButtonText: '继续导入', cancelButtonText: '取消', type: 'warning' }
        )
      } catch (e) {
        return
      }
    }

    const formData = new FormData()
    formData.append('file', file)

    const res = await gameAdminApi.importSceneDialogs(formData)
    if (res?.code !== 200) throw new Error(res?.message || '导入失败')

    const data = res.data || {}
    lastImport.total = data.total || 0
    lastImport.successCount = data.successCount || 0
    lastImport.failCount = data.failCount || 0
    lastImport.errors = (data.errors || []).map(msg => ({ msg }))

    ElMessage.success(`导入完成：总计${data.total || 0}，成功${data.successCount || 0}，失败${data.failCount || 0}`)

    if (data.errors?.length) {
      ElMessageBox.alert(data.errors.join('\n'), '导入失败明细', { confirmButtonText: '知道了', type: 'warning' })
    }

    pagination.page = 1
    await loadTable()
  } catch (e) {
    ElMessage.error(e.message || '导入失败')
  } finally {
    importing.value = false
  }
}

// 按筛选生成（只补缺失）
const handleBatchTts = async () => {
  await runTask(
    () => gameAdminApi.batchGenerateSceneDialogAudioAsync({
      sceneId: filters.sceneId || undefined,
      onlyMissing: true,
      force: false
    }),
    ttsLoading
  )
}

// 按勾选生成（只补缺失）：用于个别对话音频缺失时单独补，不重跑全量
const handleSelectedBatchTts = async () => {
  const ids = getSelectedDialogIds()
  if (!ids.length) {
    ElMessage.warning('请先勾选场景对话')
    return
  }
  await runTask(
    () => gameAdminApi.batchGenerateSceneDialogAudioByIdsAsync({
      dialogIds: ids,
      onlyMissing: true,
      force: false
    }),
    ttsLoading
  )
}

// 按筛选重新生成（覆盖旧音频）
const handleRegenerateTts = async () => {
  try {
    await ElMessageBox.confirm(
      '该操作会删除OSS中的旧音频，并按当前TTS配置重新生成并覆盖数据库音频URL。确认继续？',
      '重新生成音频',
      { type: 'warning', confirmButtonText: '继续', cancelButtonText: '取消' }
    )
  } catch (e) {
    return
  }

  await runTask(
    () => gameAdminApi.batchGenerateSceneDialogAudioAsync({
      sceneId: filters.sceneId || undefined,
      onlyMissing: false,
      force: true
    }),
    regenLoading
  )
}

// 按勾选重新生成（覆盖旧音频）：用于个别对话效果不满意时单独重跑
const handleSelectedRegenerateTts = async () => {
  const ids = getSelectedDialogIds()
  if (!ids.length) {
    ElMessage.warning('请先勾选场景对话')
    return
  }

  try {
    await ElMessageBox.confirm(
      '该操作会删除OSS中的旧音频，并按当前TTS配置重新生成并覆盖数据库音频URL。确认继续？',
      '重新生成选中对话音频',
      { type: 'warning', confirmButtonText: '继续', cancelButtonText: '取消' }
    )
  } catch (e) {
    return
  }

  await runTask(
    () => gameAdminApi.batchGenerateSceneDialogAudioByIdsAsync({
      dialogIds: ids,
      onlyMissing: false,
      force: true
    }),
    regenLoading
  )
}

onMounted(() => {
  loadScenes()
  loadTable()
  restoreRunningTask()
})

onBeforeUnmount(() => {
  stopPolling()
})
</script>

<style scoped>
.game-scene-dialog-import {
  padding: 0;
}

.toolbar-card {
  margin-bottom: 16px;
}

.toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.toolbar-left {
  display: flex;
  gap: 12px;
}

.toolbar-right {
  display: flex;
  gap: 12px;
}

/* 表格内音频播放 */
.audio-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.audio-player {
  width: 100%;
  height: 32px;
}

.cell-links {
  line-height: 1.2;
}

.cell-links .el-link {
  font-size: 12px;
}

.pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
</style>
