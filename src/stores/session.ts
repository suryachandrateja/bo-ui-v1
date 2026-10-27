import { defineStore } from 'pinia'
import { ref } from 'vue'

import * as api from '../lib/api'
import { currentUser, login as doLogin, logout as doLogout } from '../lib/client'

/**
 * Session and capability state.
 *
 * Capabilities are loaded once and consulted to decide which actions to offer.
 * Hiding an action is never the authorization boundary -- every server command
 * checks independently -- but offering one the user cannot complete is a bad
 * interface.
 */
export const useSession = defineStore('session', () => {
  const user = ref<string>('Guest')
  const status = ref<'checking' | 'guest' | 'ready'>('checking')
  const error = ref('')
  const capabilities = ref<api.Capabilities | null>(null)
  const kinds = ref<api.Kind[]>([])

  async function bootstrap() {
    status.value = 'checking'
    try {
      const who = await currentUser()
      if (!who || who === 'Guest') {
        status.value = 'guest'
        return
      }
      user.value = who
      await loadContext()
      status.value = 'ready'
    } catch {
      status.value = 'guest'
    }
  }

  async function loadContext() {
    const [caps, kindRows] = await Promise.all([api.myCapabilities(), api.listKinds()])
    capabilities.value = caps
    kinds.value = kindRows.filter((kind) => kind.enabled)
  }

  async function signIn(usr: string, pwd: string) {
    error.value = ''
    try {
      await doLogin(usr, pwd)
      await bootstrap()
    } catch (caught) {
      error.value = caught instanceof Error ? caught.message : 'Sign in failed.'
      status.value = 'guest'
    }
  }

  async function signOut() {
    await doLogout()
    user.value = 'Guest'
    capabilities.value = null
    kinds.value = []
    status.value = 'guest'
  }

  /** Whether the user may perform `capability`, optionally within one Kind or Type. */
  function can(capability: string, kind?: string, type?: string) {
    const caps = capabilities.value
    if (!caps) return false
    if (caps.deployment[capability]) return true
    if (type && caps.by_type?.[type]?.[capability]) return true
    if (!kind) return false
    return Boolean(caps.by_kind[kind]?.[capability])
  }

  return { user, status, error, capabilities, kinds, bootstrap, loadContext, signIn, signOut, can }
})
