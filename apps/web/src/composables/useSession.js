import { ref } from 'vue'
import { serverFeaturesEnabled } from '../config/server.js'
import { apiRequest } from '../utils/api.js'

/** 当前登录用户：{ id, login, avatarUrl, role } 或 null。全站共享。 */
export const currentUser = ref(null)
export const sessionLoading = ref(false)

let loaded = false
let pending = null

export function loadSession(force = false) {
  if (!serverFeaturesEnabled) return Promise.resolve(null)
  if (pending) return pending
  if (loaded && !force) return Promise.resolve(currentUser.value)
  sessionLoading.value = true
  pending = apiRequest('/me')
    .then(user => (currentUser.value = user || null))
    .catch(() => (currentUser.value = null))
    .finally(() => {
      loaded = true
      sessionLoading.value = false
      pending = null
    })
  return pending
}

export async function logout() {
  try {
    await apiRequest('/auth/logout', { method: 'POST' })
  } finally {
    currentUser.value = null
  }
}
