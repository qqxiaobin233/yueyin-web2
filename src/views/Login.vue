<template>
  <div class="auth-page">
    <div class="auth-card">
      <div class="brand">
        <img class="brand-logo" src="/logo-zhiqi-yueyun.png" alt="智启粤韵" />
        <h1 class="brand-title">智启粤韵</h1>
        <p class="brand-subtitle">管理后台登录</p>
      </div>

      <el-form
        ref="formRef"
        class="auth-form"
        :model="form"
        :rules="rules"
        label-position="top"
        @submit.prevent
      >
        <el-form-item label="账号" prop="username">
          <el-input
            v-model="form.username"
            placeholder="请输入管理员账号"
            size="large"
            clearable
            autocomplete="username"
          />
        </el-form-item>

        <el-form-item label="密码" prop="password">
          <el-input
            v-model="form.password"
            type="password"
            placeholder="请输入密码"
            size="large"
            show-password
            autocomplete="current-password"
            @keyup.enter="handleLogin"
          />
        </el-form-item>

        <el-button
          class="primary-btn"
          type="primary"
          size="large"
          :loading="loading"
          @click="handleLogin"
        >
          登录
        </el-button>
      </el-form>
    </div>
  </div>
</template>

<script setup>
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { adminAuthApi } from '@/api'
import { setTokens, normalizeAuthPayload, assertBizSuccess } from '@/utils/auth'

const router = useRouter()
const route = useRoute()

const formRef = ref()
const loading = ref(false)

const form = reactive({
  username: '',
  password: ''
})

const rules = {
  username: [{ required: true, message: '请输入管理员账号', trigger: 'blur' }],
  password: [
    { required: true, message: '请输入密码', trigger: 'blur' },
    { min: 6, message: '密码至少 6 位', trigger: 'blur' }
  ]
}

const handleLogin = async () => {
  if (!formRef.value || loading.value) return
  try {
    await formRef.value.validate()
  } catch {
    return
  }

  loading.value = true
  try {
    const res = await adminAuthApi.login({
      username: form.username.trim(),
      password: form.password
    })
    assertBizSuccess(res)
    const { accessToken, refreshToken, user } = normalizeAuthPayload(res)
    if (!accessToken || !refreshToken) {
      throw new Error('登录成功但未返回完整双 Token')
    }
    setTokens({ accessToken, refreshToken, user })
    ElMessage.success('登录成功')
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/regions'
    router.replace(redirect || '/regions')
  } catch (error) {
    const status = error?.response?.status
    let message =
      error?.response?.data?.message ||
      error?.response?.data?.msg ||
      error?.message ||
      '登录失败，请检查账号或密码'
    if (status === 404) {
      message = '管理员登录接口不存在，请先启动/部署最新后端（/api/admin/login）'
    } else if (error?.code === 'ERR_NETWORK' || message.includes('Network Error')) {
      message = '无法连接后端，请确认 yueyin-server 已在 8080 端口启动'
    }
    ElMessage.error(message)
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.auth-page {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #ffffff;
  padding: 32px 20px;
}

.auth-card {
  width: 100%;
  max-width: 420px;
}

.brand {
  text-align: center;
  margin-bottom: 36px;
}

.brand-logo {
  display: block;
  width: min(320px, 86vw);
  height: auto;
  margin: 0 auto 18px;
  object-fit: contain;
}

.brand-title {
  margin: 0;
  font-size: 36px;
  font-weight: 700;
  color: #111111;
  letter-spacing: 1px;
  line-height: 1.2;
}

.brand-subtitle {
  margin: 10px 0 0;
  font-size: 16px;
  color: #8a8a8a;
}

.auth-form {
  margin-top: 8px;
}

.auth-form :deep(.el-form-item__label) {
  font-weight: 700;
  color: #111111;
  padding-bottom: 6px;
  line-height: 1.4;
}

.auth-form :deep(.el-input__wrapper) {
  border-radius: 10px;
  box-shadow: 0 0 0 1px #dcdfe6 inset;
  padding: 4px 12px;
  min-height: 46px;
}

.auth-form :deep(.el-input__wrapper:hover),
.auth-form :deep(.el-input__wrapper.is-focus) {
  box-shadow: 0 0 0 1px #b3b3b3 inset;
}

.primary-btn {
  width: 100%;
  height: 48px;
  border: none;
  border-radius: 10px;
  background: #a4f4d3 !important;
  color: #5f6b6a !important;
  font-size: 16px;
  font-weight: 600;
  margin-top: 8px;
}

.primary-btn:hover,
.primary-btn:focus {
  background: #8eecd0 !important;
  color: #4d5756 !important;
}
</style>
