<template>
  <el-dialog
    v-model="visible"
    :title="progress.title || '批量生成音频'"
    width="560px"
    :close-on-click-modal="false"
    :close-on-press-escape="!running"
    :show-close="!running"
  >
    <div class="task-body">
      <div class="task-status-row">
        <el-tag v-if="running" type="warning" effect="dark">生成中</el-tag>
        <el-tag v-else-if="progress.status === 'SUCCESS'" type="success" effect="dark">已完成</el-tag>
        <el-tag v-else-if="progress.status === 'FAILED'" type="danger" effect="dark">失败</el-tag>
        <span class="task-count">{{ progress.processed || 0 }} / {{ progress.total || 0 }} 条</span>
        <span v-if="progress.costMs" class="task-cost">耗时 {{ (progress.costMs / 1000).toFixed(1) }}s</span>
      </div>

      <el-progress
        :percentage="progress.percent || 0"
        :status="running ? undefined : (progress.status === 'FAILED' ? 'exception' : 'success')"
        :stroke-width="18"
        text-inside
      />

      <div v-if="running && progress.currentItem" class="task-current">
        正在处理：{{ progress.currentItem }}
      </div>

      <div class="task-summary">
        <span class="ok">成功 {{ progress.successCount || 0 }}</span>
        <span class="fail">失败 {{ progress.failCount || 0 }}</span>
      </div>

      <el-alert
        v-if="progress.message"
        :title="progress.message"
        :type="progress.status === 'FAILED' ? 'error' : 'success'"
        show-icon
        :closable="false"
        style="margin-top: 12px"
      />

      <el-collapse v-if="progress.errors && progress.errors.length" style="margin-top: 12px">
        <el-collapse-item :title="`失败明细（${progress.errors.length} 条）`">
          <div class="task-errors">
            <div v-for="(err, i) in progress.errors" :key="i">{{ err }}</div>
          </div>
        </el-collapse-item>
      </el-collapse>
    </div>

    <template #footer>
      <el-button :disabled="running" @click="visible = false">
        {{ running ? '生成中，请稍候…' : '关闭' }}
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  progress: { type: Object, required: true }
})
const emit = defineEmits(['update:modelValue'])

const visible = computed({
  get: () => props.modelValue,
  set: (v) => emit('update:modelValue', v)
})

const running = computed(() => props.progress.status === 'RUNNING')
</script>

<style scoped>
.task-body {
  padding: 4px 2px;
}

.task-status-row {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
}

.task-count {
  font-size: 15px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.task-cost {
  margin-left: auto;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.task-current {
  margin-top: 10px;
  font-size: 13px;
  color: var(--el-text-color-regular);
  word-break: break-all;
}

.task-summary {
  margin-top: 10px;
  display: flex;
  gap: 18px;
  font-size: 14px;
}

.task-summary .ok {
  color: var(--el-color-success);
}

.task-summary .fail {
  color: var(--el-color-danger);
}

.task-errors {
  max-height: 240px;
  overflow: auto;
  font-size: 12px;
  line-height: 1.7;
  color: var(--el-color-danger);
  word-break: break-all;
}
</style>
