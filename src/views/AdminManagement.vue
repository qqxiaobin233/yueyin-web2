<template>
  <div class="admin-management">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>管理员管理</span>
          <el-button type="primary" @click="openCreate">新增管理员</el-button>
        </div>
      </template>

      <el-table :data="list" v-loading="loading" style="width: 100%">
        <el-table-column prop="id" label="ID" width="80" />
        <el-table-column prop="username" label="账号" min-width="140" />
        <el-table-column prop="name" label="姓名" min-width="140" />
        <el-table-column prop="status" label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="row.status === 1 ? 'success' : 'info'">
              {{ row.status === 1 ? '启用' : '禁用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="createTime" label="创建时间" min-width="170" />
        <el-table-column label="操作" width="200" fixed="right">
          <template #default="{ row }">
            <el-button size="small" type="primary" link @click="openEdit(row)">编辑</el-button>
            <el-button size="small" type="danger" link @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-dialog v-model="dialog.visible" :title="dialog.isEdit ? '编辑管理员' : '新增管理员'" width="480px">
      <el-form ref="formRef" :model="dialog.form" :rules="rules" label-width="80px">
        <el-form-item label="账号" prop="username">
          <el-input v-model="dialog.form.username" :disabled="dialog.isEdit" placeholder="登录账号" />
        </el-form-item>
        <el-form-item label="姓名" prop="name">
          <el-input v-model="dialog.form.name" placeholder="显示姓名" />
        </el-form-item>
        <el-form-item :label="dialog.isEdit ? '新密码' : '密码'" prop="password">
          <el-input
            v-model="dialog.form.password"
            type="password"
            show-password
            :placeholder="dialog.isEdit ? '不修改请留空' : '请输入密码'"
          />
        </el-form-item>
        <el-form-item label="状态" prop="status">
          <el-radio-group v-model="dialog.form.status">
            <el-radio :label="1">启用</el-radio>
            <el-radio :label="0">禁用</el-radio>
          </el-radio-group>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialog.visible = false">取消</el-button>
        <el-button type="primary" :loading="dialog.saving" @click="handleSave">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { adminManageApi } from '@/api'
import { assertBizSuccess } from '@/utils/auth'

const loading = ref(false)
const list = ref([])
const formRef = ref()

const dialog = reactive({
  visible: false,
  isEdit: false,
  saving: false,
  editId: null,
  form: {
    username: '',
    name: '',
    password: '',
    status: 1
  }
})

const validatePassword = (_rule, value, callback) => {
  if (!dialog.isEdit && !value) {
    callback(new Error('请输入密码'))
    return
  }
  if (value && value.length < 6) {
    callback(new Error('密码至少 6 位'))
    return
  }
  callback()
}

const rules = {
  username: [{ required: true, message: '请输入账号', trigger: 'blur' }],
  name: [{ required: true, message: '请输入姓名', trigger: 'blur' }],
  password: [{ validator: validatePassword, trigger: 'blur' }],
  status: [{ required: true, message: '请选择状态', trigger: 'change' }]
}

const loadList = async () => {
  loading.value = true
  try {
    const res = await adminManageApi.list()
    assertBizSuccess(res)
    list.value = res.data || []
  } catch (e) {
    const message =
      e?.response?.data?.message ||
      e?.response?.data?.msg ||
      e?.message ||
      '加载失败'
    ElMessage.error(message)
  } finally {
    loading.value = false
  }
}

const openCreate = () => {
  dialog.isEdit = false
  dialog.editId = null
  dialog.form = { username: '', name: '', password: '', status: 1 }
  dialog.visible = true
}

const openEdit = (row) => {
  dialog.isEdit = true
  dialog.editId = row.id
  dialog.form = {
    username: row.username,
    name: row.name || '',
    password: '',
    status: row.status
  }
  dialog.visible = true
}

const handleSave = async () => {
  if (!formRef.value || dialog.saving) return
  try {
    await formRef.value.validate()
  } catch {
    return
  }

  dialog.saving = true
  try {
    const payload = {
      username: dialog.form.username.trim(),
      name: dialog.form.name.trim(),
      status: dialog.form.status
    }
    if (dialog.form.password) {
      payload.password = dialog.form.password
    }

    const res = dialog.isEdit
      ? await adminManageApi.update(dialog.editId, payload)
      : await adminManageApi.create({ ...payload, password: dialog.form.password })
    assertBizSuccess(res)
    ElMessage.success('保存成功')
    dialog.visible = false
    await loadList()
  } catch (e) {
    ElMessage.error(e.message || '保存失败')
  } finally {
    dialog.saving = false
  }
}

const handleDelete = async (row) => {
  try {
    await ElMessageBox.confirm(`确定删除管理员「${row.username}」吗？`, '提示', { type: 'warning' })
    const res = await adminManageApi.remove(row.id)
    assertBizSuccess(res)
    ElMessage.success('已删除')
    await loadList()
  } catch (e) {
    if (e !== 'cancel') ElMessage.error(e.message || '删除失败')
  }
}

onMounted(loadList)
</script>

<style scoped>
.card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
</style>
