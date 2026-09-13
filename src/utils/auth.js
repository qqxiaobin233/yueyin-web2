/** 管理后台双 Token 本地存储 */
const ACCESS_TOKEN_KEY = 'accessToken'
const REFRESH_TOKEN_KEY = 'refreshToken'
const USER_INFO_KEY = 'userInfo'

export function getAccessToken() {
  return localStorage.getItem(ACCESS_TOKEN_KEY) || ''
}

export function getRefreshToken() {
  return localStorage.getItem(REFRESH_TOKEN_KEY) || ''
}

export function getUserInfo() {
  try {
    const raw = localStorage.getItem(USER_INFO_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function setTokens({ accessToken, refreshToken, user }) {
  if (accessToken) localStorage.setItem(ACCESS_TOKEN_KEY, accessToken)
  if (refreshToken) localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken)
  if (user !== undefined) {
    localStorage.setItem(USER_INFO_KEY, JSON.stringify(user || null))
  }
}

export function clearAuth() {
  localStorage.removeItem(ACCESS_TOKEN_KEY)
  localStorage.removeItem(REFRESH_TOKEN_KEY)
  localStorage.removeItem(USER_INFO_KEY)
}

function isJwtNotExpired(token) {
  if (!token) return false
  try {
    const part = token.split('.')[1]
    if (!part) return true
    const json = JSON.parse(
      decodeURIComponent(
        atob(part.replace(/-/g, '+').replace(/_/g, '/'))
          .split('')
          .map((c) => `%${`00${c.charCodeAt(0).toString(16)}`.slice(-2)}`)
          .join('')
      )
    )
    if (!json.exp) return true
    return Date.now() < json.exp * 1000
  } catch {
    return true
  }
}

export function isAuthenticated() {
  const access = getAccessToken()
  const refresh = getRefreshToken()
  if (isJwtNotExpired(access) || isJwtNotExpired(refresh)) return true
  if (access || refresh) clearAuth()
  return false
}

export function assertBizSuccess(payload) {
  if (payload && typeof payload.code !== 'undefined' && payload.code !== 200) {
    throw new Error(payload.message || payload.msg || '请求失败')
  }
  return payload
}

/** 从管理员登录/刷新响应取出双 token */
export function normalizeAuthPayload(payload = {}) {
  assertBizSuccess(payload)
  const data = payload.data && typeof payload.data === 'object' ? payload.data : payload

  const accessToken = data.accessToken || data.token || ''
  const refreshToken = data.refreshToken || ''

  const user =
    data.username || data.name || data.id
      ? {
          id: data.id,
          username: data.username,
          name: data.name
        }
      : null

  return { accessToken, refreshToken, user, raw: data }
}
