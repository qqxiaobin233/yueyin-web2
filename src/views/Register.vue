<template>
  <div class="auth-page">
    <div class="auth-card">
      <div class="brand">
        <img class="brand-logo" src="/logo-zhiqi-yueyun.svg" alt="智启粤韵" />
        <h1 class="brand-title">智启粤韵</h1>
        <p class="brand-subtitle">创建您的账号</p>
      </div>

      <el-form
        ref="formRef"
        class="auth-form"
        :model="form"
        :rules="rules"
        label-position="top"
        @submit.prevent
      >
        <div class="name-row">
          <el-form-item label="名字" prop="firstName" class="name-item">
            <el-input
              v-model="form.firstName"
              placeholder="名字"
              size="large"
              clearable
              autocomplete="given-name"
            />
          </el-form-item>
          <el-form-item label="姓氏" prop="lastName" class="name-item">
            <el-input
              v-model="form.lastName"
              placeholder="姓氏"
              size="large"
              clearable
              autocomplete="family-name"
            />
          </el-form-item>
        </div>

        <el-form-item label="电子邮件" prop="email">
          <el-input
            v-model="form.email"
            placeholder="输入您的电子邮件地址"
            size="large"
            clearable
            autocomplete="email"
          />
        </el-form-item>

        <el-form-item label="密码" prop="password">
          <el-input
            v-model="form.password"
            type="password"
            placeholder="至少 8 位密码"
            size="large"
            show-password
            autocomplete="new-password"
          />
        </el-form-item>

        <el-form-item label="确认密码" prop="confirmPassword">
          <el-input
            v-model="form.confirmPassword"
            type="password"
            placeholder="再次输入密码"
            size="large"
            show-password
            autocomplete="new-password"
            @keyup.enter="handleRegister"
          />
        </el-form-item>

        <el-button
          class="primary-btn"
          type="primary"
          size="large"
          :loading="loading"
          @click="handleRegister"
        >
          注册
        </el-button>
      </el-form>

      <div class="auth-footer">
        <span>已有账号？</span>
        <router-link class="text-link" to="/login">登录 →</router-link>
      </div>
    </div>
  </div>
</template>

<script setup>
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { authApi } from '@/api'
import { setTokens, normalizeAuthPayload, assertBizSuccess } from '@/utils/auth'

const router = useRouter()
const formRef = ref()
const loading = ref(false)

const form = reactive({
  firstName: '',
  lastName: '',
  email: '',
  password: '',
  confirmPassword: ''
})

const validateConfirmPassword = (_rule, value, callback) => {
  if (!value) {
    callback(new Error('请再次输入密码'))
    return
  }
  if (value !== form.password) {
    callback(new Error('两次输入的密码不一致'))
    return
  }
  callback()
}

const rules = {
  firstName: [{ required: true, message: '请输入名字', trigger: 'blur' }],
  lastName: [{ required: true, message: '请输入姓氏', trigger: 'blur' }],
  email: [
    { required: true, message: '请输入电子邮件地址', trigger: 'blur' },
    { type: 'email', message: '请输入有效的电子邮件地址', trigger: 'blur' }
  ],
  password: [
    { required: true, message: '请输入密码', trigger: 'blur' },
    { min: 8, message: '密码至少 8 位', trigger: 'blur' }
  ],
  confirmPassword: [{ required: true, validator: validateConfirmPassword, trigger: 'blur' }]
}

const handleRegister = async () => {
  if (!formRef.value || loading.value) return
  try {
    await formRef.value.validate()
  } catch {
    return
  }

  loading.value = true
  try {
    const res = await authApi.register({
      firstName: form.firstName.trim(),
      lastName: form.lastName.trim(),
      email: form.email.trim(),
      password: form.password
    })
    assertBizSuccess(res)
    const { accessToken, refreshToken, user } = normalizeAuthPayload(res)

    if (!accessToken || !refreshToken) {
      ElMessage.success('注册成功，请登录')
      router.replace({
        path: '/login',
        query: { email: form.email.trim() }
      })
      return
    }

    setTokens({ accessToken, refreshToken, user })
    ElMessage.success('注册成功')
    router.replace('/regions')
  } catch (error) {
    const message =
      error?.response?.data?.message ||
      error?.response?.data?.msg ||
      error?.message ||
      '注册失败，请稍后重试'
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
  width: min(280px, 78vw);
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

.name-row {
  display: flex;
  gap: 12px;
}

.name-item {
  flex: 1;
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

.text-link {
  border: none;
  background: transparent;
  color: #2f80ed;
  cursor: pointer;
  padding: 0;
  font-size: 14px;
  text-decoration: none;
}

.text-link:hover {
  text-decoration: underline;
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

.auth-footer {
  margin-top: 28px;
  text-align: center;
  font-size: 14px;
  color: #606266;
  display: flex;
  justify-content: center;
  gap: 6px;
}

@media (max-width: 480px) {
  .name-row {
    flex-direction: column;
    gap: 0;
  }
}
</style>
