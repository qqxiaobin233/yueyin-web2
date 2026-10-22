<template>
  <div class="attraction-management">
    <el-tabs v-model="activeTab" class="main-tabs">
      <!-- ============ Tab 1：图片管理 ============ -->
      <el-tab-pane label="图片管理" name="images">
        <el-card shadow="never">
          <el-alert
            v-if="loadError || (!imagesLoading && !backendImageCount)"
            type="error"
            show-icon
            :closable="false"
            style="margin-bottom: 14px"
            :title="loadError ? '图片列表加载失败' : '接口返回 0 张图片'"
            :description="(loadError
              ? loadError + '。'
              : '分类「热门景点」下没有查到任何资源。') +
              '当前连接的后端：' + apiBase +
              '。请确认该后端连接的数据库中已导入 asset_image 资源记录（本地库可执行 sql/asset_image_local_sync.sql 同步）。'"
          />
          <div class="filter-row between">
            <div class="filter-group">
              <el-radio-group v-model="imageCityFilter" size="small">
                <el-radio-button label="全部" />
                <el-radio-button v-for="c in CITIES" :key="c" :label="c" />
              </el-radio-group>
              <el-radio-group v-model="imageSlotFilter" size="small" class="slot-filter">
                <el-radio-button label="全部位置" />
                <el-radio-button label="城市主图" />
                <el-radio-button label="导游服务封面" />
                <el-radio-button label="详情副图" />
              </el-radio-group>
            </div>
            <div class="filter-group">
              <span class="match-stat">
                后端共 <b>{{ backendImageCount }}</b> 张，已匹配 <b :class="{ ok: matchedCount > 0 }">{{ matchedCount }}</b> / {{ imageRows.length }} 张
              </span>
              <el-button :icon="Refresh" circle size="small" @click="reload" />
            </div>
          </div>

          <el-table :data="filteredImageRows" v-loading="imagesLoading" stripe>
            <el-table-column label="城市" width="90">
              <template #default="{ row }">
                <span class="city-name">{{ row.city }}</span>
              </template>
            </el-table-column>

            <el-table-column label="图片位置" width="170">
              <template #default="{ row }">
                <el-tag size="small" :type="row.slot === '风景图' ? 'success' : 'info'">{{ row.label }}</el-tag>
              </template>
            </el-table-column>

            <el-table-column label="资源命名" width="190">
              <template #default="{ row }">
                <code class="slot-code">{{ row.city }}{{ row.slot }}</code>
              </template>
            </el-table-column>

            <el-table-column label="当前图片" min-width="240">
              <template #default="{ row }">
                <div v-if="row.image" class="preview-wrap">
                  <el-image
                    :src="row.image.fileUrl"
                    :preview-src-list="[row.image.fileUrl]"
                    fit="cover"
                    class="preview-img"
                    preview-teleported
                  />
                  <div class="meta">
                    <div class="meta-name">{{ row.image.originalName }}</div>
                    <div class="meta-sub">{{ formatTime(row.image.updateTime || row.image.createTime) }}</div>
                  </div>
                </div>
                <el-tag v-else type="warning">未配置（网站使用本地默认图）</el-tag>
              </template>
            </el-table-column>

            <el-table-column label="操作" width="250" fixed="right">
              <template #default="{ row }">
                <div class="op-row">
                  <el-upload
                    :show-file-list="false"
                    :auto-upload="false"
                    accept="image/*"
                    @change="(file) => onPickFile(row, file)"
                  >
                    <el-button type="primary" size="small" :loading="row.uploading">
                      {{ row.image ? '更换图片' : '上传图片' }}
                    </el-button>
                  </el-upload>
                  <el-button size="small" @click="openPreview(row)">预览</el-button>
                  <el-button
                    v-if="row.image"
                    type="danger"
                    size="small"
                    @click="onDeleteImage(row)"
                  >
                    删除
                  </el-button>
                </div>
              </template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-tab-pane>

      <!-- ============ Tab 2：导游服务管理 ============ -->
      <el-tab-pane label="导游服务管理" name="guides">
        <el-card shadow="never">
          <el-alert
            type="info"
            show-icon
            :closable="false"
            title="导游服务是什么？"
            description="网站「热门景点」页里每个城市可以预约的导游项目（如「广州 经典城市一日导览」）就来自这里：标题、价格、评分、成团人数、封面图序号都可在下方增删改，保存后网站立即生效；封面图请在「图片管理」Tab 中按『导游服务封面 1-4』上传。"
            style="margin-bottom: 14px"
          />
          <el-alert
            v-if="guidesBackendMissing"
            type="warning"
            show-icon
            :closable="false"
            title="后端接口未部署"
            description="管理端的导游服务接口（/api/admin/attractions/guides）还不存在，请先执行 attraction_guide_init.sql 并重新部署后端，该 Tab 才能增删改；图片管理 Tab 不受影响。"
            style="margin-bottom: 14px"
          />
          <div class="filter-row between">
            <el-select v-model="guideCityFilter" size="small" style="width: 160px" @change="loadGuides">
              <el-option v-for="c in CITIES" :key="c" :label="c" :value="c" />
            </el-select>
            <el-button type="primary" size="small" :disabled="guidesBackendMissing" @click="openGuideDialog(null)">新增导游服务</el-button>
          </div>

          <el-table :data="guides" v-loading="guidesLoading" stripe>
            <el-table-column prop="title" label="标题" min-width="220" show-overflow-tooltip />
            <el-table-column label="分类" width="100">
              <template #default="{ row }">
                <el-tag size="small">{{ categoryLabel(row.category) }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="价格" width="100">
              <template #default="{ row }">¥{{ row.price }}</template>
            </el-table-column>
            <el-table-column label="评分" width="80">
              <template #default="{ row }">{{ row.rating }}</template>
            </el-table-column>
            <el-table-column label="成团人数" width="90">
              <template #default="{ row }">{{ row.maxPeople }}人</template>
            </el-table-column>
            <el-table-column label="封面序号" width="90">
              <template #default="{ row }">{{ row.coverIndex }}</template>
            </el-table-column>
            <el-table-column label="排序" width="70" prop="sortOrder" />
            <el-table-column label="启用" width="80">
              <template #default="{ row }">
                <el-tag size="small" :type="row.isActive ? 'success' : 'danger'">{{ row.isActive ? '启用' : '停用' }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="150" fixed="right">
              <template #default="{ row }">
                <el-button size="small" type="primary" link @click="openGuideDialog(row)">编辑</el-button>
                <el-button size="small" type="danger" link @click="onDeleteGuide(row)">删除</el-button>
              </template>
            </el-table-column>
          </el-table>

          <el-empty v-if="!guidesLoading && !guides.length" description="该城市暂无导游服务，点击右上角「新增导游服务」添加" />
        </el-card>
      </el-tab-pane>
    </el-tabs>

    <!-- 导游服务编辑弹窗 -->
    <el-dialog v-model="guideDialogVisible" :title="guideForm.id ? '编辑导游服务' : '新增导游服务'" width="520px">
      <el-form :model="guideForm" label-width="90px">
        <el-form-item label="城市">
          <el-select v-model="guideForm.city" style="width: 100%">
            <el-option v-for="c in CITIES" :key="c" :label="c" :value="c" />
          </el-select>
        </el-form-item>
        <el-form-item label="标题">
          <el-input v-model="guideForm.title" maxlength="120" placeholder="如：广州 经典城市一日导览" />
        </el-form-item>
        <el-form-item label="分类">
          <el-select v-model="guideForm.category" style="width: 100%">
            <el-option label="经典路线 (default)" value="default" />
            <el-option label="美食 (food)" value="food" />
            <el-option label="文化 (culture)" value="culture" />
            <el-option label="亲子 (family)" value="family" />
          </el-select>
        </el-form-item>
        <el-form-item label="简介">
          <el-input v-model="guideForm.description" type="textarea" :rows="2" maxlength="500" placeholder="一句话介绍该服务" />
        </el-form-item>
        <el-form-item label="价格(元)">
          <el-input-number v-model="guideForm.price" :min="0" :max="99999" :precision="2" style="width: 100%" />
        </el-form-item>
        <el-form-item label="评分">
          <el-input-number v-model="guideForm.rating" :min="0" :max="5" :precision="1" :step="0.1" style="width: 100%" />
        </el-form-item>
        <el-form-item label="成团人数">
          <el-input-number v-model="guideForm.maxPeople" :min="1" :max="50" style="width: 100%" />
        </el-form-item>
        <el-form-item label="封面序号">
          <el-select v-model="guideForm.coverIndex" style="width: 100%">
            <el-option v-for="i in 4" :key="i" :label="`${guideForm.city}_导游服务_${i}`" :value="i" />
          </el-select>
        </el-form-item>
        <el-form-item label="排序">
          <el-input-number v-model="guideForm.sortOrder" :min="0" :max="999" style="width: 100%" />
        </el-form-item>
        <el-form-item label="是否启用">
          <el-switch v-model="guideForm.isActive" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="guideDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="guideSaving" @click="saveGuide">保存</el-button>
      </template>
    </el-dialog>

    <!-- 网站效果预览弹窗 -->
    <el-dialog v-model="previewVisible" :title="previewTitle" width="560px" class="preview-dialog">
      <div class="site-preview">
        <!-- 城市主图：模拟网站热门景点页顶部 Banner -->
        <template v-if="previewRow && previewRow.slot === '_风景图'">
          <div class="pv-scenery">
            <img class="pv-scenery-img" :src="previewRow.image?.fileUrl || ''" alt="" />
            <div class="pv-scenery-mask"></div>
            <div class="pv-scenery-text">
              <div class="pv-scenery-city">{{ previewRow.city }} · 热门景点</div>
              <div class="pv-scenery-sub">粤港澳大湾区 · 个性化行程定制</div>
            </div>
          </div>
          <div class="pv-note">该图为网站「热门景点」选择 {{ previewRow.city }} 后的顶部大图</div>
        </template>

        <!-- 导游服务封面：模拟导游卡片 -->
        <template v-else-if="previewRow && previewRow.slot.startsWith('_导游服务')">
          <div class="pv-guide-card">
            <img class="pv-guide-img" :src="previewRow.image?.fileUrl || ''" alt="" />
            <div class="pv-guide-body">
              <div class="pv-guide-title">{{ slotGuideTitle(previewRow) }}</div>
              <div class="pv-guide-meta">⭐ 4.8 · ¥299/人 · 可同行 6 人</div>
              <div class="pv-guide-actions">
                <span class="pv-btn ghost">查看详情</span>
                <span class="pv-btn primary">预约</span>
              </div>
            </div>
          </div>
          <div class="pv-note">该图为网站「热门景点」页 {{ previewRow.city }} 的导游服务卡片封面（{{ previewRow.label }}）</div>
        </template>

        <!-- 详情副图：模拟导游详情页右侧小图 -->
        <template v-else-if="previewRow">
          <div class="pv-detail">
            <img class="pv-detail-main" :src="previewRow.image?.fileUrl || ''" alt="" />
          </div>
          <div class="pv-note">该图显示在网站「{{ previewRow.city }}」导游详情页的图片区域</div>
        </template>

        <div v-if="previewRow && !previewRow.image" class="pv-empty">该位置还未上传图片，网站将显示本地默认图</div>
      </div>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Refresh } from '@element-plus/icons-vue'
import { assetApi, attractionApi } from '@/api'

const CITIES = ['广州', '深圳', '珠海', '佛山', '东莞', '中山', '江门', '肇庆', '惠州', '香港', '澳门']
const CATEGORY = '热门景点'
// 当前连接的后端地址（用于 0 张图片时的自诊断提示）
const apiBase = import.meta.env.VITE_API_BASE_URL || '/api'
// 图片槽位：与网站端约定一致（originalName = 城市 + 槽位名）
const SLOTS = [
  { slot: '_风景图', label: '城市主图（顶部大图）', desc: '城市风景图（热门景点页顶部主图）' },
  { slot: '_导游服务_1', label: '导游服务封面 1（经典）', desc: '导游服务封面（经典路线卡片）' },
  { slot: '_导游服务_2', label: '导游服务封面 2（美食）', desc: '导游服务封面（美食卡片）' },
  { slot: '_导游服务_3', label: '导游服务封面 3（文化）', desc: '导游服务封面（文化卡片）' },
  { slot: '_导游服务_4', label: '导游服务封面 4（亲子）', desc: '导游服务封面（亲子卡片）' },
  { slot: '_导游详情_副图_1', label: '导游详情副图 1', desc: '导游详情页右侧副图 1' },
  { slot: '_导游详情_副图_2', label: '导游详情副图 2', desc: '导游详情页右侧副图 2' }
]

const activeTab = ref('images')

/* ===================== 图片管理 ===================== */
const imagesLoading = ref(false)
const imageCityFilter = ref('全部')
const imageSlotFilter = ref('全部位置')
const imageRows = ref(
  CITIES.flatMap((city) => SLOTS.map((s) => ({ city, slot: s.slot, label: s.label, desc: s.desc, image: null, uploading: false })))
)
const backendImageCount = ref(0)
const matchedCount = ref(0)
const loadError = ref('')

const SLOT_FILTERS = [
  { key: '城市主图', match: (slot) => slot === '_风景图' },
  { key: '导游服务封面', match: (slot) => slot.startsWith('_导游服务') },
  { key: '详情副图', match: (slot) => slot.startsWith('_导游详情_副图') }
]

const filteredImageRows = computed(() =>
  imageRows.value.filter((r) => {
    if (imageCityFilter.value !== '全部' && r.city !== imageCityFilter.value) return false
    const f = SLOT_FILTERS.find((x) => x.key === imageSlotFilter.value)
    if (f && !f.match(r.slot)) return false
    return true
  })
)

/* ===================== 网站效果预览 ===================== */
const previewVisible = ref(false)
const previewRow = ref(null)

const previewTitle = computed(() =>
  previewRow.value ? `网站效果预览 · ${previewRow.value.city}${previewRow.value.slot}` : '网站效果预览'
)

const openPreview = (row) => {
  previewRow.value = row
  previewVisible.value = true
}

const slotGuideTitle = (row) => {
  const idx = Number((row.slot.match(/_(\d)$/) || [])[1] || 1)
  const names = { 1: '经典城市一日导览', 2: '美食探店 + 地标打卡', 3: '人文历史深度讲解', 4: '亲子轻松半日游' }
  return `${row.city} ${names[idx] || '经典城市一日导览'}`
}

const fetchImagePage = async (params) => {
  const res = await assetApi.getImageList(params)
  if (res && Number(res.code) !== 200) {
    throw new Error(res.message || res.msg || `接口返回 code=${res.code}`)
  }
  const page = res?.data || {}
  return { records: page.records || [], total: page.total || 0 }
}

const loadImages = async () => {
  imagesLoading.value = true
  loadError.value = ''
  try {
    let records = []
    // 1) 按分类查询（一次拉 100 条，覆盖 77 张）
    try {
      const r = await fetchImagePage({ page: 1, pageSize: 100, category: CATEGORY })
      records = r.records
    } catch (e) {
      loadError.value = `按分类查询失败：${e.message}`
    }
    // 2) 分类查不到时，全量拉取（最多 5 页）后在本地按分类过滤（兼容 category 字段缺失/查询异常的情况）
    if (!records.length) {
      const all = []
      for (let p = 1; p <= 5; p++) {
        const r = await fetchImagePage({ page: p, pageSize: 100 })
        all.push(...(r.records || []))
        if ((r.records || []).length < 100) break
      }
      records = all.filter((r) => (r.category || '') === CATEGORY)
      if (records.length) {
        loadError.value = ''
      }
    }
    backendImageCount.value = records.length
    let matched = 0
    imageRows.value.forEach((row) => {
      const strip = (s) => (s || '').replace(/\.(jpg|jpeg|png|gif|webp)$/i, '')
      const target = row.city + row.slot
      const withStrip = records.map((img) => ({ img, name: strip(img.originalName) }))
      // 先精确匹配（去扩展名），再退化为前缀匹配（如「广州_风景图 拷贝」）
      let hits = withStrip.filter((x) => x.name === target).map((x) => x.img)
      if (!hits.length) {
        hits = withStrip.filter((x) => x.name.startsWith(target)).map((x) => x.img)
      }
      hits.sort((a, b) => new Date(b.updateTime || b.createTime) - new Date(a.updateTime || a.createTime))
      row.image = hits[0] || null
      if (row.image) matched += 1
    })
    matchedCount.value = matched
  } catch (e) {
    loadError.value = e?.message || '加载景点图片列表失败'
    backendImageCount.value = 0
    matchedCount.value = 0
  } finally {
    imagesLoading.value = false
  }
}

const onPickFile = async (row, file) => {
  const raw = file?.raw || file
  if (!raw) return
  if (!raw.type || !raw.type.startsWith('image/')) {
    ElMessage.warning('请选择图片文件')
    return
  }
  row.uploading = true
  try {
    const ext = (raw.name.match(/\.[a-zA-Z0-9]+$/) || ['.jpg'])[0]
    const targetName = `${row.city}${row.slot}${ext}`

    if (row.image?.id) {
      const fd = new FormData()
      fd.append('file', raw, targetName)
      fd.append('originalName', `${row.city}${row.slot}`)
      fd.append('category', CATEGORY)
      fd.append('description', `${row.city} ${row.desc}`)
      await assetApi.replaceImage(row.image.id, fd)
      ElMessage.success(`${row.city}${row.label} 已更换`)
    } else {
      const fd = new FormData()
      fd.append('file', raw, targetName)
      fd.append('category', CATEGORY)
      fd.append('description', `${row.city} ${row.desc}`)
      await assetApi.uploadImage(fd)
      ElMessage.success(`${row.city}${row.label} 已上传`)
    }
    await loadImages()
  } catch (e) {
    ElMessage.error(e?.message || '操作失败')
  } finally {
    row.uploading = false
  }
}

const onDeleteImage = async (row) => {
  try {
    await ElMessageBox.confirm(
      `确定删除「${row.city}${row.slot}」这张图片吗？删除后网站将回退显示本地默认图。`,
      '删除确认',
      { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' }
    )
  } catch {
    return
  }
  try {
    await assetApi.deleteImage(row.image.id)
    ElMessage.success('删除成功')
    await loadImages()
  } catch (e) {
    ElMessage.error(e?.message || '删除失败')
  }
}

/* ===================== 导游服务管理 ===================== */
const guidesLoading = ref(false)
const guideCityFilter = ref('广州')
const guides = ref([])
const guidesBackendMissing = ref(false)
const guideDialogVisible = ref(false)
const guideSaving = ref(false)
const guideForm = ref({})

const CATEGORY_LABELS = { default: '经典路线', food: '美食', culture: '文化', family: '亲子' }
const categoryLabel = (c) => CATEGORY_LABELS[c] || c || '-'

const loadGuides = async () => {
  guidesLoading.value = true
  guidesBackendMissing.value = false
  try {
    const res = await attractionApi.listGuides({ city: guideCityFilter.value })
    guides.value = res?.data?.data || res?.data || []
  } catch (e) {
    // 后端尚未部署该接口（404/405/501）时静默降级，不弹报错；仅在真正异常时提示
    const status = e?.response?.status
    if (status === 404 || status === 405 || status === 501 || status === 403) {
      guidesBackendMissing.value = true
    } else {
      ElMessage.error(e?.message || '加载导游服务失败')
    }
    guides.value = []
  } finally {
    guidesLoading.value = false
  }
}

const openGuideDialog = (row) => {
  guideForm.value = row
    ? { ...row }
    : {
        city: guideCityFilter.value,
        category: 'default',
        title: '',
        description: '',
        rating: 4.8,
        price: 299,
        maxPeople: 6,
        coverIndex: 1,
        sortOrder: guides.value.length + 1,
        isActive: true
      }
  guideDialogVisible.value = true
}

const saveGuide = async () => {
  const f = guideForm.value
  if (!f.title || !f.title.trim()) {
    ElMessage.warning('请填写服务标题')
    return
  }
  guideSaving.value = true
  try {
    if (f.id) {
      await attractionApi.updateGuide(f.id, f)
      ElMessage.success('导游服务已更新')
    } else {
      await attractionApi.createGuide(f)
      ElMessage.success('导游服务已新增')
    }
    guideDialogVisible.value = false
    await loadGuides()
  } catch (e) {
    ElMessage.error(e?.message || '保存失败')
  } finally {
    guideSaving.value = false
  }
}

const onDeleteGuide = async (row) => {
  try {
    await ElMessageBox.confirm(`确定删除「${row.title}」吗？`, '删除确认', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消'
    })
  } catch {
    return
  }
  try {
    await attractionApi.deleteGuide(row.id)
    ElMessage.success('删除成功')
    await loadGuides()
  } catch (e) {
    ElMessage.error(e?.message || '删除失败')
  }
}

const formatTime = (t) => {
  if (!t) return ''
  return String(t).replace('T', ' ').slice(0, 16)
}

const reload = () => {
  loadImages()
  loadGuides()
}

onMounted(reload)
</script>

<style scoped>
.attraction-management {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.main-tabs :deep(.el-tabs__header) {
  margin-bottom: 0;
}

.filter-row {
  margin-bottom: 14px;
}

.filter-row.between {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.match-stat {
  font-size: 13px;
  color: #909399;
}

.match-stat b.ok {
  color: #67c23a;
}

.city-name {
  font-weight: 600;
}

.slot-code {
  font-size: 12px;
  background: rgba(0, 0, 0, 0.04);
  padding: 2px 6px;
  border-radius: 4px;
  color: #606266;
}

.preview-wrap {
  display: flex;
  align-items: center;
  gap: 12px;
}

.preview-img {
  width: 120px;
  height: 68px;
  border-radius: 6px;
  flex: 0 0 auto;
}

.meta-name {
  font-size: 13px;
  color: #303133;
}

.meta-sub {
  margin-top: 4px;
  font-size: 12px;
  color: #909399;
}

.filter-group {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.slot-filter {
  margin-left: 12px;
}

.op-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: nowrap;
}

.op-row :deep(.el-upload) {
  display: inline-flex;
}

/* ===== 网站效果预览 ===== */
.site-preview {
  background: linear-gradient(135deg, #b2e6e6 0%, #85d8d8 100%);
  border-radius: 14px;
  padding: 16px;
}

.pv-scenery {
  position: relative;
  height: 170px;
  border-radius: 12px;
  overflow: hidden;
  background: #d8f0f0;
}

.pv-scenery-img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.pv-scenery-mask {
  position: absolute;
  inset: 0;
  background: linear-gradient(100deg, rgba(4, 62, 74, 0.78) 0%, rgba(10, 122, 143, 0.28) 100%);
}

.pv-scenery-text {
  position: relative;
  z-index: 1;
  height: 100%;
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 0 18px;
  color: #fff;
}

.pv-scenery-city {
  font-size: 20px;
  font-weight: 900;
}

.pv-scenery-sub {
  margin-top: 6px;
  font-size: 12px;
  opacity: 0.85;
}

.pv-guide-card {
  display: flex;
  gap: 12px;
  background: #fff;
  border-radius: 12px;
  padding: 10px;
  box-shadow: 0 6px 18px rgba(5, 93, 111, 0.12);
}

.pv-guide-img {
  width: 150px;
  height: 104px;
  border-radius: 10px;
  object-fit: cover;
  flex: 0 0 auto;
}

.pv-guide-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 8px;
}

.pv-guide-title {
  font-size: 15px;
  font-weight: 800;
  color: #023c48;
}

.pv-guide-meta {
  font-size: 12px;
  color: rgba(2, 60, 72, 0.66);
}

.pv-guide-actions {
  display: flex;
  gap: 8px;
}

.pv-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 28px;
  padding: 0 14px;
  border-radius: 999px;
  font-size: 12px;
}

.pv-btn.ghost {
  border: 1px solid rgba(5, 93, 111, 0.3);
  color: #055d6f;
}

.pv-btn.primary {
  background: linear-gradient(135deg, #0490a5, #06c3b6);
  color: #fff;
}

.pv-detail-main {
  width: 100%;
  height: 200px;
  object-fit: cover;
  border-radius: 12px;
  display: block;
  background: #fff;
}

.pv-note {
  margin-top: 10px;
  font-size: 12px;
  color: rgba(2, 60, 72, 0.75);
  text-align: center;
}

.pv-empty {
  margin-top: 10px;
  padding: 8px 12px;
  border-radius: 8px;
  background: rgba(230, 162, 60, 0.14);
  color: #b45309;
  font-size: 12px;
  text-align: center;
}
</style>
