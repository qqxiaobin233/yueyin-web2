<template>
  <div class="asset-management">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>资源图片管理</span>
          <div>
            <el-button type="success" @click="showGenerate3dDialog = true">
              <el-icon><MagicStick /></el-icon>
              AI 生成3D
            </el-button>
            <el-button type="primary" @click="showUploadDialog = true">
              <el-icon><Plus /></el-icon>
              上传图片
            </el-button>
          </div>
        </div>
      </template>
      
      <!-- 搜索和筛选栏 -->
      <div class="search-bar">
        <el-input
          v-model="searchKeyword"
          placeholder="搜索文件名或描述"
          style="width: 300px; margin-right: 10px;"
          @input="handleSearch"
          clearable
        >
          <template #prefix>
            <el-icon><Search /></el-icon>
          </template>
        </el-input>
        <el-select
          v-model="selectedCategory"
          placeholder="选择分类"
          style="width: 200px; margin-right: 10px;"
          clearable
          @change="handleSearch"
        >
          <el-option label="全部" value="" />
          <el-option label="启动页" value="启动页" />
          <el-option label="首页" value="首页" />
          <el-option label="游戏介绍界面" value="游戏介绍界面" />
          <el-option label="网站" value="网站" />
          <el-option label="其他" value="other" />
        </el-select>
        <el-button @click="handleSearch">搜索</el-button>
        <el-button @click="resetSearch">重置</el-button>
      </div>
      
      <!-- 图片列表 -->
      <el-table :data="imageList" style="width: 100%" v-loading="loading">
        <el-table-column type="selection" width="55" />
        <el-table-column prop="id" label="ID" width="80" />
        <el-table-column label="预览" width="120">
          <template #default="scope">
            <el-image
              v-if="String(scope.row.contentType || '').startsWith('image/')"
              :src="scope.row.fileUrl"
              :preview-src-list="[scope.row.fileUrl]"
              fit="cover"
              style="width: 100px; height: 100px; cursor: pointer;"
              :lazy="true"
            />
            <el-link v-else :href="scope.row.fileUrl" target="_blank" type="primary">下载</el-link>
          </template>
        </el-table-column>
        <el-table-column prop="originalName" label="文件名" width="200" />
        <el-table-column prop="category" label="分类" width="100">
          <template #default="scope">
            <el-tag>{{ scope.row.category || 'other' }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="description" label="描述" show-overflow-tooltip />
        <el-table-column prop="fileSize" label="文件大小" width="120">
          <template #default="scope">
            {{ formatFileSize(scope.row.fileSize) }}
          </template>
        </el-table-column>
        <el-table-column prop="createTime" label="上传时间" width="180">
          <template #default="scope">
            {{ formatDateTime(scope.row.createTime) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="200" :fixed="isMobile ? false : 'right'">
          <template #default="scope">
            <el-button size="small" type="primary" @click="editImage(scope.row)">编辑</el-button>
            <el-button size="small" type="danger" @click="deleteImage(scope.row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
      
      <!-- 分页 -->
      <div class="pagination">
        <el-pagination
          :current-page="pagination.page"
          :page-size="pagination.pageSize"
          :page-sizes="[10, 20, 50, 100]"
          :total="pagination.total"
          layout="total, sizes, prev, pager, next, jumper"
          @size-change="handleSizeChange"
          @current-change="handlePageChange"
        />
      </div>
    </el-card>
    
    <!-- 上传图片对话框 -->
    <el-dialog
      v-model="showUploadDialog"
      title="上传图片"
      width="600px"
      @close="resetUploadForm"
    >
      <el-form :model="uploadForm" :rules="uploadRules" ref="uploadFormRef" label-width="100px">
        <el-form-item label="选择图片" prop="file">
          <el-upload
            class="image-uploader"
            :auto-upload="false"
            :show-file-list="false"
            :on-change="handleFileChange"
            :before-upload="beforeUpload"
            accept="image/*,.glb"
            drag
          >
            <img v-if="uploadForm.previewUrl" :src="uploadForm.previewUrl" class="image-preview" />
            <el-icon v-else class="image-uploader-icon"><Plus /></el-icon>
            <div class="upload-tip">点击或拖拽图片到此处上传</div>
          </el-upload>
        </el-form-item>
        <el-form-item label="分类" prop="category">
          <el-select v-model="uploadForm.category" placeholder="请选择分类" style="width: 100%;">
            <el-option label="启动页" value="启动页" />
            <el-option label="首页" value="首页" />
            <el-option label="游戏介绍界面" value="游戏介绍界面" />
            <el-option label="网站" value="网站" />
            <el-option label="其他" value="other" />
          </el-select>
        </el-form-item>
        <el-form-item label="描述" prop="description">
          <el-input
            v-model="uploadForm.description"
            type="textarea"
            :rows="3"
            placeholder="请输入图片描述（可选）"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="showUploadDialog = false">取消</el-button>
        <el-button type="primary" @click="handleUpload" :loading="uploading">上传</el-button>
      </template>
    </el-dialog>

    <!-- AI 生成3D 对话框 -->
    <el-dialog
      v-model="showGenerate3dDialog"
      title="AI 生成3D模型"
      width="640px"
      @close="resetGenerate3dForm"
    >
      <el-alert
        title="基于参考图生成带贴图的 GLB 3D 模型（火山引擎 Doubao-Seed3D-2.0），单次约 3~8 分钟，生成后自动入库并创建默认展示配置。"
        type="info"
        :closable="false"
        show-icon
        style="margin-bottom: 16px;"
      />
      <el-form :model="generate3dForm" label-width="96px">
        <el-form-item label="参考图" required>
          <div class="gen3d-ref-row">
            <div class="gen3d-ref-thumb">
              <img v-if="generate3dForm.referencePreview" :src="generate3dForm.referencePreview" alt="参考图" />
              <el-icon v-else><Picture /></el-icon>
            </div>
            <div class="gen3d-ref-action">
              <el-upload
                class="gen3d-uploader"
                :auto-upload="false"
                :show-file-list="false"
                :on-change="handleReferenceChange"
                :before-upload="beforeUpload"
                accept="image/*"
              >
                <el-button size="small" type="primary" plain :loading="referenceUploading">
                  <el-icon><Upload /></el-icon>
                  选择参考图
                </el-button>
              </el-upload>
              <div class="gen3d-ref-tip">
                请上传正面、清晰、背景干净的图片（人物/动物/物品均可），生成效果更佳
              </div>
            </div>
          </div>
        </el-form-item>
        <el-form-item label="提示词">
          <el-input
            v-model="generate3dForm.prompt"
            type="textarea"
            :rows="2"
            placeholder="可选，补充描述希望生成的效果，如：卡通风格、红色衣服"
          />
        </el-form-item>
        <el-form-item label="分类">
          <el-select v-model="generate3dForm.category" style="width: 100%;">
            <el-option label="首页" value="首页" />
            <el-option label="启动页" value="启动页" />
            <el-option label="游戏介绍界面" value="游戏介绍界面" />
            <el-option label="网站" value="网站" />
            <el-option label="其他" value="other" />
          </el-select>
        </el-form-item>
        <el-form-item label="文件名">
          <el-input v-model="generate3dForm.fileName" placeholder="可选，默认自动命名（.glb）" />
        </el-form-item>
        <el-form-item label="描述">
          <el-input v-model="generate3dForm.description" placeholder="可选，入库后显示在资源列表" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="showGenerate3dDialog = false">取消</el-button>
        <el-button
          type="primary"
          :loading="generate3dSubmitting"
          :disabled="!generate3dForm.referenceUrl"
          @click="submitGenerate3d"
        >
          开始生成
        </el-button>
      </template>
    </el-dialog>

    <!-- AI 生成3D 进度弹窗 -->
    <el-dialog
      v-model="generate3dProgressVisible"
      title="AI 生成3D 进度"
      width="520px"
      :show-close="generate3dTask && (generate3dTask.status === 'SUCCESS' || generate3dTask.status === 'FAILED')"
      :close-on-click-modal="false"
      :close-on-press-escape="false"
      @closed="stopGenerate3dPolling"
    >
      <div v-if="generate3dTask" class="gen3d-progress">
        <div class="gen3d-progress-status">
          <el-tag
            :type="generate3dTask.status === 'SUCCESS' ? 'success' : (generate3dTask.status === 'FAILED' ? 'danger' : 'warning')"
            size="large"
          >
            {{ generate3dStatusText(generate3dTask.status) }}
          </el-tag>
          <span class="gen3d-progress-stage">{{ generate3dTask.stage }}</span>
        </div>
        <el-progress
          :percentage="generate3dTask.percent || 0"
          :status="generate3dTask.status === 'FAILED' ? 'exception' : (generate3dTask.status === 'SUCCESS' ? 'success' : undefined)"
          :stroke-width="18"
          text-inside
        />
        <div v-if="generate3dTask.status === 'SUCCESS'" class="gen3d-progress-result">
          <p>{{ generate3dTask.message }}</p>
          <p>模型文件已存入资源列表（分类：{{ generate3dTask.category || '首页' }}），可在列表中编辑其 3D 展示参数。</p>
        </div>
        <div v-else-if="generate3dTask.status === 'FAILED'" class="gen3d-progress-error">
          <p>{{ generate3dTask.error || generate3dTask.message }}</p>
          <p class="gen3d-progress-tip">可关闭本窗口后重试；若多次失败请检查参考图或稍后再试。</p>
        </div>
        <div v-else class="gen3d-progress-tip">
          生成期间可离开本页面，任务会在后台继续；刷新页面后也会自动恢复进度显示。
        </div>
      </div>
      <template #footer>
        <el-button v-if="generate3dTask && (generate3dTask.status === 'SUCCESS' || generate3dTask.status === 'FAILED')" type="primary" @click="closeGenerate3dProgress">
          知道了
        </el-button>
        <el-button v-else @click="generate3dProgressVisible = false">后台运行</el-button>
      </template>
    </el-dialog>
    
    <!-- 编辑图片对话框：左侧参数编辑，右侧实时预览 -->
    <el-dialog
      v-model="showEditDialog"
      title="编辑图片信息"
      width="1120px"
      top="5vh"
      @close="resetEditForm"
    >
      <div class="edit-layout">
        <!-- 左：参数编辑 -->
        <div class="edit-left">
          <el-form :model="editForm" :rules="editRules" ref="editFormRef" label-width="96px">
            <!-- 紧凑替换区：小缩略图 + 上传入口，不再占大块空间 -->
            <el-form-item label="替换文件">
              <div class="replace-row">
                <div class="replace-thumb">
                  <img
                    v-if="String(editForm.contentType || '').startsWith('image/') && editForm.fileUrl"
                    :src="editForm.fileUrl"
                    alt="预览"
                  />
                  <el-icon v-else><Picture /></el-icon>
                </div>
                <div class="replace-action">
                  <el-upload
                    class="replace-uploader"
                    :auto-upload="false"
                    :show-file-list="false"
                    :on-change="handleEditFileChange"
                    :before-upload="beforeUpload"
                    accept="image/*,.glb"
                  >
                    <el-button size="small" type="primary" plain>
                      <el-icon><Upload /></el-icon>
                      选择文件替换
                    </el-button>
                  </el-upload>
                  <div class="replace-tip">支持图片 / .glb，点击按钮选择新文件</div>
                </div>
              </div>
            </el-form-item>
            <el-form-item label="文件名">
              <el-input v-model="editForm.originalName" size="default" />
            </el-form-item>
            <el-form-item label="分类" prop="category">
              <el-select v-model="editForm.category" placeholder="请选择分类" style="width: 100%;">
                <el-option label="启动页" value="启动页" />
                <el-option label="首页" value="首页" />
                <el-option label="游戏介绍界面" value="游戏介绍界面" />
                <el-option label="网站" value="网站" />
                <el-option label="其他" value="other" />
              </el-select>
            </el-form-item>
            <el-form-item label="描述" prop="description">
              <el-input
                v-model="editForm.description"
                type="textarea"
                :rows="2"
                placeholder="请输入图片描述"
              />
            </el-form-item>
          </el-form>

          <!-- 3D 参数编辑（仅 .glb 文件展示） -->
          <template v-if="isEditingGlb">
            <div class="glb-param-title">
              <span>3D 展示参数</span>
              <span class="glb-param-sub">修改后点击「保存3D配置」生效，右侧可实时预览</span>
            </div>
            <el-form label-width="110px" class="glb-param-form">
              <el-form-item label="水平位置">
                <el-slider v-model="glbConfig.model_left" :min="-300" :max="500" :step="5" show-input />
                <div class="glb-param-tip">单位 rpx，左 ← → 右，控制模型在小程序页面中的左右位置</div>
              </el-form-item>
              <el-form-item label="垂直位置">
                <el-slider v-model="glbConfig.model_bottom" :min="-100" :max="600" :step="5" show-input />
                <div class="glb-param-tip">单位 rpx，下 ← → 上，控制模型距离页面底部的高度</div>
              </el-form-item>
              <el-form-item label="初始朝向">
                <el-slider v-model="glbConfig.model_rotation" :min="-180" :max="180" :step="5" show-input />
                <div class="glb-param-tip">单位 度，模型加载完成时正面朝向的角度</div>
              </el-form-item>
              <el-form-item label="模型大小">
                <el-slider v-model="glbConfig.model_scale" :min="0.3" :max="3" :step="0.1" show-input />
                <div class="glb-param-tip">1.0 为默认适配大小，大于 1 放大、小于 1 缩小（小程序端生效）</div>
              </el-form-item>
              <el-form-item label="亮度">
                <el-slider v-model="glbConfig.model_brightness" :min="0.1" :max="2.0" :step="0.1" show-input />
                <div class="glb-param-tip">环境光与主光强度系数，画面偏暗时适当调高</div>
              </el-form-item>
              <el-form-item label="自动旋转速度">
                <el-slider v-model="glbConfig.model_auto_speed" :min="0" :max="3" :step="0.1" show-input />
                <div class="glb-param-tip">0 为不自动旋转，数值越大转得越快</div>
              </el-form-item>
              <el-form-item label="摆动幅度">
                <el-slider v-model="glbConfig.model_auto_amp" :min="0" :max="30" :step="1" show-input />
                <div class="glb-param-tip">单位 度，模型在初始朝向附近左右摆动的范围，0 为不摆动</div>
              </el-form-item>
              <el-form-item>
                <el-button @click="resetGlbConfig">重置默认值</el-button>
                <el-button type="primary" :loading="glbSaving" @click="saveGlbConfig">保存3D配置</el-button>
                <el-button :loading="optimizing" @click="optimizeGlbFile">轻量化模型</el-button>
              </el-form-item>
              <div class="glb-optimize-tip">
                当前体积约 {{ formatSize(editForm.fileSize) }}。AI 生成的模型常带 4K 贴图（40MB+），
                点「轻量化模型」把贴图降到 1024 并重编码，通常可省 70%~90%，小程序加载明显变快。
              </div>
            </el-form>
          </template>
        </div>

        <!-- 右：效果实时预览 -->
        <div class="edit-right">
          <div class="preview-panel">
            <div class="preview-panel-title">效果预览</div>
            <div class="preview-stage">
              <!-- 注意：model-viewer 的布尔属性（autoRotate / cameraControls）必须用驼峰写法绑定成
                   DOM property。写成 :auto-rotate="false" 时 Vue 会渲染成 auto-rotate="false"，
                   而 Lit 的 Boolean 转换器只看属性是否存在，"false" 也算 true → 关不掉自动旋转 -->
              <model-viewer
                v-if="isEditingGlb && editForm.fileUrl"
                ref="previewEl"
                :key="previewKey"
                :src="editForm.fileUrl"
                :autoRotate="previewAutoRotate && glbConfig.model_auto_speed > 0"
                :rotationPerSecond="`${Math.round(glbConfig.model_auto_speed * 30)}deg`"
                :orientation="`0deg 0deg ${glbConfig.model_rotation}deg`"
                :exposure="glbConfig.model_brightness"
                environment-image="neutral"
                shadow-intensity="0"
                interaction-prompt="none"
                :cameraControls="true"
                :touchAction="'pan-y'"
                style="width: 100%; height: 420px; background: #f5f7fa;"
                @load="onPreviewLoaded"
                @error="onPreviewError"
                @progress="onPreviewProgress"
              />
              <el-image
                v-else-if="String(editForm.contentType || '').startsWith('image/') && editForm.fileUrl"
                :src="editForm.fileUrl"
                fit="contain"
                style="width: 100%; height: 420px; background: #f5f7fa;"
              />
              <div v-else class="glb-preview-empty" style="height: 420px;">暂无预览</div>

              <!-- 加载/失败遮罩：模型真正加载完成（load 事件）后才撤掉 -->
              <div
                v-if="isEditingGlb && editForm.fileUrl && previewState !== 'loaded'"
                class="preview-mask"
              >
                <template v-if="previewState === 'error'">
                  <div class="preview-mask-title">模型加载失败</div>
                  <div class="preview-mask-sub">{{ previewError || '无法读取模型文件' }}</div>
                  <div class="preview-mask-actions">
                    <el-button size="small" @click="reloadPreview">重新加载</el-button>
                    <a class="preview-mask-link" :href="editForm.fileUrl" target="_blank" rel="noopener">
                      在新窗口打开
                    </a>
                  </div>
                </template>
                <template v-else>
                  <el-icon class="preview-mask-icon is-loading"><Loading /></el-icon>
                  <div class="preview-mask-title">
                    模型加载中{{ previewPercent > 0 ? ` ${previewPercent}%` : '…' }}
                  </div>
                  <div class="preview-mask-sub">{{ previewSizeTip }}</div>
                </template>
              </div>
            </div>
          </div>
          <div class="preview-hint">
            <template v-if="isEditingGlb">
              <div class="preview-rotate-toggle">
                <el-checkbox v-model="previewAutoRotate" size="small">预览自动旋转</el-checkbox>
                <el-button size="small" link type="primary" @click="resetPreviewCamera">
                  复位视角
                </el-button>
              </div>
              <div>
                可拖拽旋转、滚轮缩放查看细节；左侧参数调整会即时反映到这里（大小参数在小程序端生效）
              </div>
            </template>
            <template v-else> 当前文件的预览效果 </template>
          </div>
        </div>
      </div>

      <template #footer>
        <el-button @click="showEditDialog = false">取消</el-button>
        <el-button type="primary" @click="handleUpdate" :loading="updating">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus, Search, Upload, Picture, MagicStick, Loading } from '@element-plus/icons-vue'
import { assetApi, glbConfigApi, model3dApi } from '@/api'

const loading = ref(false)
const uploading = ref(false)
const updating = ref(false)
const showUploadDialog = ref(false)
const showEditDialog = ref(false)
const searchKeyword = ref('')
const selectedCategory = ref('')

const imageList = ref([])
const pagination = ref({
  page: 1,
  pageSize: 10,
  total: 0
})

const isMobile = ref(false)

const updateIsMobile = () => {
  isMobile.value = window.matchMedia('(max-width: 768px)').matches
}

const isEditingGlb = ref(false)
const glbSaving = ref(false)

// ---- GLB 预览加载状态（原来的 poster 槽在加载失败时永远不会消失，导致一直"模型加载中"）----
const previewKey = ref(0)
const previewState = ref('loading') // loading | loaded | error
const previewPercent = ref(0)
const previewError = ref('')
const previewAutoRotate = ref(false) // 默认不自动旋转，方便确认"初始朝向"是否正面

const previewSizeTip = computed(() => {
  const size = Number(editForm.value.fileSize || 0)
  if (!size) return '首次打开需要下载模型文件，请稍候'
  const mb = size / 1024 / 1024
  return `文件约 ${mb >= 1 ? mb.toFixed(1) + ' MB' : Math.round(size / 1024) + ' KB'}，首次打开需要下载`
})

const resetPreviewState = () => {
  previewState.value = 'loading'
  previewPercent.value = 0
  previewError.value = ''
}

const onPreviewLoaded = () => {
  previewState.value = 'loaded'
  previewPercent.value = 100
}

const onPreviewProgress = (e) => {
  const p = Number(e && e.detail && e.detail.totalProgress)
  if (!Number.isFinite(p)) return
  previewPercent.value = Math.max(0, Math.min(100, Math.round(p * 100)))
}

const onPreviewError = (e) => {
  const detail = (e && e.detail) || {}
  previewState.value = 'error'
  previewError.value =
    detail.type === 'loadfailure'
      ? '模型文件读取失败（可能被跨域策略拦截或文件损坏）'
      : String(detail.sourceError?.message || detail.type || '未知错误')
  console.error('[3D预览] 加载失败', detail)
}

const reloadPreview = () => {
  resetPreviewState()
  previewKey.value += 1
}

// 预览元素引用（自定义元素，Vue 存的是 DOM 节点）
const previewEl = ref(null)

// 复位视角：把自动旋转累积的角度和手动拖拽的相机位置都清掉，
// 回到「正面 + 默认俯角」，也就是左侧参数（初始朝向/亮度）对应的标准视角
const resetPreviewCamera = () => {
  const mv = previewEl.value
  if (!mv) return
  try {
    // 清掉 auto-rotate 累积的转台角度
    if (typeof mv.resetTurntableRotation === 'function') mv.resetTurntableRotation()
    // 回到默认正面视角（第 1 个值 theta=0 正对模型，第 2 个值 phi 为俯角）
    mv.cameraOrbit = '0deg 75deg auto'
    if (typeof mv.jumpCameraToGoal === 'function') mv.jumpCameraToGoal()
  } catch (e) {
    console.warn('[3D预览] 复位视角失败', e)
  }
}

// ---- GLB 轻量化 ----
const optimizing = ref(false)

const formatSize = (bytes) => {
  const n = Number(bytes || 0)
  if (!n) return '未知'
  if (n >= 1024 * 1024) return (n / 1024 / 1024).toFixed(2) + ' MB'
  return Math.round(n / 1024) + ' KB'
}

const optimizeGlbFile = async () => {
  if (!editForm.value.id) return
  optimizing.value = true
  try {
    const res = await assetApi.optimizeGlb(editForm.value.id, 1024)
    const data = res?.data || {}
    if (res && res.code !== undefined && res.code !== 200) {
      ElMessage.error(res.msg || '处理失败')
      return
    }
    if (!data.changed) {
      ElMessage.info(`已经是紧凑体积（${formatSize(data.beforeBytes)}），无需再压缩`)
      return
    }
    editForm.value.fileSize = data.afterBytes
    ElMessage.success(
      `已压缩：${formatSize(data.beforeBytes)} → ${formatSize(data.afterBytes)}（省 ${data.savedPercent}%）`
    )
    // 文件内容变了，重新加载预览（URL 不变，需要强制重建元素）
    reloadPreview()
    loadImageList()
  } catch (e) {
    ElMessage.error('处理失败：' + (e.message || '未知错误'))
  } finally {
    optimizing.value = false
  }
}

const glbConfig = ref({
  model_left: 20,
  model_bottom: 30,
  model_rotation: 0,
  model_brightness: 0.8,
  model_scale: 1,
  model_auto_speed: 1.2,
  model_auto_amp: 10
})

const resetGlbConfig = () => {
  glbConfig.value = {
    model_left: 20,
    model_bottom: 30,
    model_rotation: 0,
    model_brightness: 0.8,
    model_scale: 1,
    model_auto_speed: 1.2,
    model_auto_amp: 10
  }
}

const loadGlbConfig = async (assetImageId) => {
  if (!assetImageId) return
  try {
    const res = await glbConfigApi.getByAssetImageId(assetImageId)
    if (res.code === 200 && res.data) {
      glbConfig.value = {
        model_left: res.data.modelLeft ?? 20,
        model_bottom: res.data.modelBottom ?? 30,
        model_rotation: res.data.modelRotation ?? 0,
        model_brightness: res.data.modelBrightness ?? 0.8,
        model_scale: res.data.modelScale ?? 1,
        model_auto_speed: res.data.modelAutoSpeed ?? 1.2,
        model_auto_amp: res.data.modelAutoAmp ?? 10
      }
    } else {
      resetGlbConfig()
    }
  } catch (e) {
    resetGlbConfig()
  }
}

const saveGlbConfig = async () => {
  if (!editForm.value.id) return
  glbSaving.value = true
  try {
    const payload = {
      modelLeft: glbConfig.value.model_left,
      modelBottom: glbConfig.value.model_bottom,
      modelRotation: glbConfig.value.model_rotation,
      modelBrightness: glbConfig.value.model_brightness,
      modelScale: glbConfig.value.model_scale,
      modelAutoSpeed: glbConfig.value.model_auto_speed,
      modelAutoAmp: glbConfig.value.model_auto_amp
    }
    const res = await glbConfigApi.saveByAssetImageId(editForm.value.id, payload)
    if (res.code === 200) {
      ElMessage.success('3D配置已保存')
      await loadGlbConfig(editForm.value.id)
    } else {
      ElMessage.error(res.msg || res.message || '保存失败')
    }
  } catch (e) {
    ElMessage.error('保存失败')
  } finally {
    glbSaving.value = false
  }
}

// ==================== AI 生成3D ====================
const showGenerate3dDialog = ref(false)
const generate3dSubmitting = ref(false)
const referenceUploading = ref(false)
const generate3dForm = ref({
  referenceFile: null,
  referenceUrl: '',
  referencePreview: '',
  prompt: '',
  category: '首页',
  fileName: '',
  description: ''
})
const generate3dProgressVisible = ref(false)
const generate3dTask = ref(null)
let generate3dPollTimer = null

const resetGenerate3dForm = () => {
  generate3dForm.value = {
    referenceFile: null,
    referenceUrl: '',
    referencePreview: '',
    prompt: '',
    category: '首页',
    fileName: '',
    description: ''
  }
}

// 选择参考图：先传到 OSS 拿到公网 URL（不写入资源库，避免污染列表）
const handleReferenceChange = async (file) => {
  const raw = file && file.raw
  if (!raw) return
  const isImage = raw.type ? raw.type.startsWith('image/') : /\.(png|jpe?g|webp)$/i.test(raw.name || '')
  if (!isImage) {
    ElMessage.error('参考图只能是图片文件')
    return
  }
  const maxMb = 10
  const isLtMax = raw.size / 1024 / 1024 < maxMb
  if (!isLtMax) {
    ElMessage.error(`参考图大小不能超过 ${maxMb}MB!`)
    return
  }
  referenceUploading.value = true
  try {
    const fd = new FormData()
    fd.append('file', raw)
    const res = await model3dApi.uploadReference(fd)
    if (res.code === 200 && res.data && res.data.url) {
      generate3dForm.value.referenceUrl = res.data.url
      generate3dForm.value.referencePreview = res.data.url
      ElMessage.success('参考图已就绪')
    } else {
      ElMessage.error(res.msg || res.message || '参考图上传失败')
    }
  } catch (e) {
    console.error('参考图上传失败:', e)
    ElMessage.error('参考图上传失败')
  } finally {
    referenceUploading.value = false
  }
}

const submitGenerate3d = async () => {
  if (!generate3dForm.value.referenceUrl) {
    ElMessage.error('请先上传参考图')
    return
  }
  generate3dSubmitting.value = true
  try {
    const res = await model3dApi.generate({
      referenceImageUrl: generate3dForm.value.referenceUrl,
      prompt: generate3dForm.value.prompt || '',
      category: generate3dForm.value.category || '首页',
      fileName: generate3dForm.value.fileName || '',
      description: generate3dForm.value.description || ''
    })
    if (res.code === 200 && res.data && res.data.taskId) {
      generate3dTask.value = res.data
      generate3dProgressVisible.value = true
      showGenerate3dDialog.value = false
      startGenerate3dPolling(res.data.taskId)
    } else {
      ElMessage.error(res.msg || res.message || '提交失败')
    }
  } catch (e) {
    console.error('提交3D生成失败:', e)
    ElMessage.error(e.message || '提交失败')
  } finally {
    generate3dSubmitting.value = false
  }
}

const startGenerate3dPolling = (taskId) => {
  stopGenerate3dPolling()
  const poll = async () => {
    try {
      const res = await model3dApi.getTask(taskId)
      if (res.code === 200 && res.data) {
        generate3dTask.value = res.data
        if (res.data.status === 'SUCCESS') {
          stopGenerate3dPolling()
          ElMessage.success('3D模型生成成功，已加入资源列表')
          loadImageList()
          return
        }
        if (res.data.status === 'FAILED') {
          stopGenerate3dPolling()
          return
        }
      }
    } catch (e) {
      console.warn('轮询3D任务失败', e)
    }
    generate3dPollTimer = setTimeout(poll, 3000)
  }
  generate3dPollTimer = setTimeout(poll, 1500)
}

const stopGenerate3dPolling = () => {
  if (generate3dPollTimer) {
    clearTimeout(generate3dPollTimer)
    generate3dPollTimer = null
  }
}

const closeGenerate3dProgress = () => {
  generate3dProgressVisible.value = false
  stopGenerate3dPolling()
}

const generate3dStatusText = (status) => {
  const map = {
    QUEUED: '排队中',
    RUNNING: '生成中',
    SUCCESS: '已完成',
    FAILED: '失败'
  }
  return map[status] || status
}

// 刷新页面后恢复进行中的任务（最多展示最近一个）
const restoreGenerate3dTasks = async () => {
  try {
    const res = await model3dApi.recentTasks(5)
    if (res.code === 200 && Array.isArray(res.data)) {
      const running = res.data.find((t) => t.status === 'RUNNING' || t.status === 'QUEUED')
      if (running) {
        generate3dTask.value = running
        generate3dProgressVisible.value = true
        startGenerate3dPolling(running.taskId)
      }
    }
  } catch (e) {
    // 静默失败：不影响页面正常使用
  }
}

const uploadForm = ref({
  file: null,
  previewUrl: '',
  category: '',
  description: ''
})

const editForm = ref({
  id: null,
  originalName: '',
  fileUrl: '',
  contentType: '',
  file: null,
  previewUrl: '',
  category: '',
  description: ''
})

const uploadFormRef = ref(null)
const editFormRef = ref(null)

const uploadRules = {
  file: [{ required: true, message: '请选择图片文件', trigger: 'change' }],
  category: [{ required: true, message: '请选择分类', trigger: 'change' }]
}

const editRules = {
  category: [{ required: true, message: '请选择分类', trigger: 'change' }]
}

const resetEditForm = () => {
  editForm.value.file = null
  editForm.value.previewUrl = ''
  isEditingGlb.value = false
  if (editFormRef.value) {
    editFormRef.value.clearValidate()
  }
}

// 编辑替换文件选择
const handleEditFileChange = (file) => {
  const raw = file && file.raw
  editForm.value.file = raw || null
  if (raw && raw.size) editForm.value.fileSize = raw.size

  if (raw && raw.type && String(raw.type).startsWith('image/')) {
    const reader = new FileReader()
    reader.onload = (e) => {
      editForm.value.previewUrl = e.target.result
      // 预览图优先展示替换后的
      editForm.value.fileUrl = e.target.result
      editForm.value.contentType = raw.type
    }
    reader.readAsDataURL(raw)
    return
  }

  // GLB：直接用本地 blob 预览替换后的模型（不必先上传），并重置加载状态
  editForm.value.previewUrl = ''
  editForm.value.contentType = (raw && raw.type) || 'model/gltf-binary'
  if (raw) {
    if (editForm.value._blobUrl) URL.revokeObjectURL(editForm.value._blobUrl)
    const blobUrl = URL.createObjectURL(raw)
    editForm.value._blobUrl = blobUrl
    editForm.value.fileUrl = blobUrl
    resetPreviewState()
    previewKey.value += 1
  }
}

// 加载图片列表
const loadImageList = async () => {
  loading.value = true
  try {
    const response = await assetApi.getImageList({
      page: pagination.value.page,
      pageSize: pagination.value.pageSize,
      category: selectedCategory.value || undefined,
      keyword: searchKeyword.value || undefined
    })
    
    if (response.code === 200) {
      imageList.value = response.data.records || []
      pagination.value.total = response.data.total || 0
    } else {
      ElMessage.error(response.msg || '加载图片列表失败')
    }
  } catch (error) {
    console.error('加载图片列表失败:', error)
    ElMessage.error('加载图片列表失败')
  } finally {
    loading.value = false
  }
}

// 搜索
const handleSearch = () => {
  pagination.value.page = 1
  loadImageList()
}

// 重置搜索
const resetSearch = () => {
  searchKeyword.value = ''
  selectedCategory.value = ''
  handleSearch()
}

// 分页大小改变
const handleSizeChange = (size) => {
  pagination.value.pageSize = size
  pagination.value.page = 1
  loadImageList()
}

// 页码改变
const handlePageChange = (page) => {
  pagination.value.page = page
  loadImageList()
}

// 文件选择
const handleFileChange = (file) => {
  uploadForm.value.file = file.raw
  if (file?.raw?.type && String(file.raw.type).startsWith('image/')) {
    const reader = new FileReader()
    reader.onload = (e) => {
      uploadForm.value.previewUrl = e.target.result
    }
    reader.readAsDataURL(file.raw)
  } else {
    uploadForm.value.previewUrl = ''
  }
}

// 上传前验证
const beforeUpload = (file) => {
  const name = String(file?.name || '').toLowerCase()
  const isGlb = name.endsWith('.glb')
  const isImage = file.type && String(file.type).startsWith('image/')
  const isAllowed = isImage || isGlb

  if (!isAllowed) {
    ElMessage.error('只能上传图片或glb文件!')
    return false
  }

  const maxMb = isGlb ? 50 : 10
  const isLtMax = file.size / 1024 / 1024 < maxMb
  if (!isLtMax) {
    ElMessage.error(`文件大小不能超过 ${maxMb}MB!`)
    return false
  }
  return false // 阻止自动上传
}

// 上传图片
const handleUpload = async () => {
  if (!uploadFormRef.value) return
  
  await uploadFormRef.value.validate(async (valid) => {
    if (!valid) return
    
    if (!uploadForm.value.file) {
      ElMessage.error('请选择图片文件')
      return
    }
    
    uploading.value = true
    try {
      const formData = new FormData()
      formData.append('file', uploadForm.value.file)
      if (uploadForm.value.category) {
        formData.append('category', uploadForm.value.category)
      }
      if (uploadForm.value.description) {
        formData.append('description', uploadForm.value.description)
      }
      
      const response = await assetApi.uploadImage(formData)
      
      if (response.code === 200) {
        ElMessage.success('上传成功')
        showUploadDialog.value = false
        resetUploadForm()
        loadImageList()
      } else {
        ElMessage.error(response.msg || '上传失败')
      }
    } catch (error) {
      console.error('上传图片失败:', error)
      ElMessage.error('上传失败')
    } finally {
      uploading.value = false
    }
  })
}

// 重置上传表单
const resetUploadForm = () => {
  uploadForm.value = {
    file: null,
    previewUrl: '',
    category: '',
    description: ''
  }
  if (uploadFormRef.value) {
    uploadFormRef.value.resetFields()
  }
}

// 编辑图片
const editImage = (row) => {
  // 释放上一次替换文件产生的 blob URL，避免内存泄漏
  const prevBlob = editForm.value && editForm.value._blobUrl
  if (prevBlob) {
    try { URL.revokeObjectURL(prevBlob) } catch (e) {}
  }

  editForm.value = {
    id: row.id,
    originalName: row.originalName,
    fileUrl: row.fileUrl,
    contentType: row.contentType,
    fileSize: row.fileSize || 0,
    file: null,
    previewUrl: '',
    category: row.category || '',
    description: row.description || ''
  }

  const name = String(row.originalName || '').toLowerCase()
  const ct = String(row.contentType || '').toLowerCase()
  isEditingGlb.value = name.endsWith('.glb') || ct === 'model/gltf-binary'
  resetPreviewState()
  previewAutoRotate.value = false
  if (isEditingGlb.value) {
    loadGlbConfig(row.id)
  }
  showEditDialog.value = true
}

// 更新图片信息
const handleUpdate = async () => {
  if (!editFormRef.value) return
  
  await editFormRef.value.validate(async (valid) => {
    if (!valid) return
    
    updating.value = true
    try {
      const params = {}
      if (editForm.value.originalName) {
        params.originalName = editForm.value.originalName
      }
      if (editForm.value.category) {
        params.category = editForm.value.category
      }
      if (editForm.value.description !== undefined) {
        params.description = editForm.value.description
      }

      // 先更新文字信息
      const response = await assetApi.updateImage(editForm.value.id, params)
      if (response.code !== 200) {
        ElMessage.error(response.msg || '更新失败')
        return
      }

      // 如选择了替换图片，则调用替换接口（后端会删旧OSS+更新DB）
      if (editForm.value.file) {
        const fd = new FormData()
        fd.append('file', editForm.value.file)
        if (editForm.value.originalName) fd.append('originalName', editForm.value.originalName)
        if (editForm.value.category) fd.append('category', editForm.value.category)
        if (editForm.value.description !== undefined) fd.append('description', editForm.value.description)

        const rep = await assetApi.replaceImage(editForm.value.id, fd)
        if (rep.code !== 200) {
          ElMessage.error(rep.msg || '替换失败')
          return
        }
      }
      
      ElMessage.success('更新成功')
      showEditDialog.value = false
      loadImageList()
    } catch (error) {
      console.error('更新图片信息失败:', error)
      ElMessage.error('更新失败')
    } finally {
      updating.value = false
    }
  })
}

// 删除图片
const deleteImage = async (row) => {
  try {
    await ElMessageBox.confirm(
      `确定要删除图片 "${row.originalName}" 吗？此操作将同时删除OSS中的文件，且不可恢复！`,
      '提示',
      {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning'
      }
    )
    
    const response = await assetApi.deleteImage(row.id)
    
    if (response.code === 200) {
      ElMessage.success('删除成功')
      loadImageList()
    } else {
      ElMessage.error(response.msg || '删除失败')
    }
  } catch (error) {
    if (error !== 'cancel') {
      console.error('删除图片失败:', error)
      ElMessage.error('删除失败')
    }
  }
}

// 格式化文件大小
const formatFileSize = (bytes) => {
  if (!bytes) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i]
}

// 格式化日期时间
const formatDateTime = (dateTime) => {
  if (!dateTime) return ''
  const date = new Date(dateTime)
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  })
}

onMounted(() => {
  updateIsMobile()
  window.addEventListener('resize', updateIsMobile)
  loadImageList()
  restoreGenerate3dTasks()
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', updateIsMobile)
  stopGenerate3dPolling()
})
</script>

<style scoped>
.asset-management {
  padding: 0;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.card-header > div {
  display: flex;
  gap: 10px;
}

/* AI 生成3D 对话框 */
.gen3d-ref-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.gen3d-ref-thumb {
  width: 88px;
  height: 88px;
  border: 1px solid #ebeef5;
  border-radius: 6px;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #f5f7fa;
  color: #909399;
  font-size: 26px;
  flex-shrink: 0;
}

.gen3d-ref-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.gen3d-ref-action {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.gen3d-ref-tip {
  font-size: 12px;
  color: #909399;
  line-height: 1.5;
  max-width: 380px;
}

.gen3d-progress-status {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 14px;
}

.gen3d-progress-stage {
  font-size: 13px;
  color: #606266;
}

.gen3d-progress-result,
.gen3d-progress-error {
  margin-top: 14px;
  font-size: 13px;
  color: #606266;
  line-height: 1.7;
}

.gen3d-progress-error {
  color: #f56c6c;
}

.gen3d-progress-tip {
  margin-top: 14px;
  font-size: 12px;
  color: #909399;
  line-height: 1.6;
}

.search-bar {
  margin-bottom: 20px;
  display: flex;
  align-items: center;
}

@media (max-width: 768px) {
  .search-bar {
    flex-wrap: nowrap;
    overflow-x: auto;
    overflow-y: hidden;
    -webkit-overflow-scrolling: touch;
    gap: 10px;
    padding-bottom: 2px;
  }

  .search-bar :deep(.el-input),
  .search-bar :deep(.el-select),
  .search-bar :deep(.el-button) {
    flex-shrink: 0;
  }
}

.image-uploader {
  width: 100%;
}

.image-uploader :deep(.el-upload) {
  width: 100%;
  border: 1px dashed #d9d9d9;
  border-radius: 6px;
  cursor: pointer;
  position: relative;
  overflow: hidden;
  transition: all 0.3s;
}

.image-uploader :deep(.el-upload:hover) {
  border-color: #409EFF;
}

.image-uploader-icon {
  font-size: 28px;
  color: #8c939d;
  width: 100%;
  height: 178px;
  text-align: center;
  line-height: 178px;
}

.image-preview {
  width: 100%;
  height: 178px;
  object-fit: cover;
  display: block;
}

.upload-tip {
  text-align: center;
  color: #606266;
  font-size: 12px;
  margin-top: 10px;
}

/* 3D 配置面板：实时预览 + 参数说明 */
/* 编辑弹窗：左参数 + 右预览 双栏布局 */
.edit-layout {
  display: flex;
  gap: 20px;
  align-items: flex-start;
}

.edit-left {
  flex: 1;
  min-width: 420px;
}

.edit-right {
  width: 480px;
  flex-shrink: 0;
  /* 右侧预览整体下移并相对左栏垂直居中，视觉更平衡 */
  align-self: center;
  margin-top: 24px;
  position: sticky;
  top: 16px;
}

/* 预览舞台：模型 + 加载/失败遮罩 */
.preview-stage {
  position: relative;
  background: #f5f7fa;
}

.preview-mask {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 24px;
  text-align: center;
  background: rgba(245, 247, 250, 0.94);
  z-index: 2;
}

.preview-mask-icon {
  font-size: 26px;
  color: #409eff;
}

.preview-mask-title {
  font-size: 14px;
  font-weight: 600;
  color: #303133;
}

.preview-mask-sub {
  font-size: 12px;
  color: #909399;
  max-width: 92%;
  line-height: 1.6;
  word-break: break-all;
}

.preview-mask-actions {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-top: 2px;
}

.preview-mask-link {
  font-size: 12px;
  color: #409eff;
  text-decoration: none;
}

.preview-rotate-toggle {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-bottom: 6px;
}

/* 紧凑替换区 */
.replace-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.replace-thumb {
  width: 72px;
  height: 72px;
  border: 1px solid #ebeef5;
  border-radius: 6px;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #f5f7fa;
  color: #909399;
  font-size: 24px;
  flex-shrink: 0;
}

.replace-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.replace-action {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.replace-tip {
  font-size: 12px;
  color: #909399;
}

/* 右侧预览面板 */
.preview-panel {
  border: 1px solid #ebeef5;
  border-radius: 8px;
  overflow: hidden;
  background: #fff;
}

.preview-panel-title {
  padding: 10px 14px;
  font-size: 14px;
  font-weight: 600;
  color: #303133;
  border-bottom: 1px solid #ebeef5;
  background: #fafafa;
}

.preview-hint {
  margin-top: 10px;
  font-size: 12px;
  color: #909399;
  line-height: 1.6;
  display: flex;
  flex-direction: column;
}

/* 3D 参数区 */
.glb-param-title {
  display: flex;
  align-items: baseline;
  gap: 10px;
  margin: 4px 0 12px;
  padding-top: 12px;
  border-top: 1px dashed #ebeef5;
  font-size: 14px;
  font-weight: 600;
  color: #303133;
}

.glb-param-sub {
  font-size: 12px;
  font-weight: 400;
  color: #909399;
}

.glb-param-form .el-slider {
  margin-right: 130px;
}

@media (max-width: 1080px) {
  .edit-layout {
    flex-direction: column;
  }

  .edit-left {
    min-width: 0;
    width: 100%;
  }

  .edit-right {
    width: 100%;
  }
}

.glb-preview-empty {
  height: 120px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #909399;
  font-size: 13px;
  background: #f5f7fa;
}

.glb-param-tip {
  font-size: 12px;
  color: #909399;
  line-height: 1.4;
  margin-top: 2px;
}

.glb-optimize-tip {
  margin: -4px 0 8px;
  padding: 8px 10px;
  font-size: 12px;
  line-height: 1.6;
  color: #606266;
  background: #f4f8ff;
  border: 1px solid #d9ecff;
  border-radius: 6px;
}

.pagination {
  margin-top: 20px;
  display: flex;
  justify-content: flex-end;
}
</style>

