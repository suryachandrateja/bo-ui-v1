/**
 * Typed client for the control plane's command surface.
 *
 * Every command returns the same envelope -- `{ data, schema_version, warnings }`
 * -- and every failure arrives as a coded error. That uniformity is deliberate
 * on the server side, so this client unwraps it in exactly one place and the
 * rest of the app never inspects a response shape.
 */

const API_BASE = import.meta.env.VITE_FRAPPE_API_BASE ?? '/api'
const PAGE_BASE = API_BASE.replace(/\/api\/?$/, '')

let csrfToken = ''

export type Envelope<T> = {
  data: T
  schema_version?: number | null
  warnings?: string[]
}

export class CommandError extends Error {
  code: string
  fieldErrors: { path: string; code: string; message: string }[]

  constructor(message: string, code = 'UNKNOWN', fieldErrors: CommandError['fieldErrors'] = []) {
    super(message)
    this.name = 'CommandError'
    this.code = code
    this.fieldErrors = fieldErrors
  }
}

async function csrf(): Promise<string> {
  if (csrfToken) return csrfToken
  const response = await fetch(`${PAGE_BASE}/app`, { credentials: 'include' })
  const html = await response.text()
  const match = html.match(/frappe\.csrf_token\s*=\s*["']([^"']+)["']/)
  if (!match?.[1]) throw new CommandError('This session did not provide an authorization token.', 'NO_CSRF')
  csrfToken = match[1]
  return csrfToken
}

export function resetCsrf() {
  csrfToken = ''
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? 'GET').toUpperCase()
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    ...(init.headers as Record<string, string> | undefined),
  }
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method) && path !== '/method/login') {
    headers['X-Frappe-CSRF-Token'] = await csrf()
  }

  const response = await fetch(`${API_BASE}${path}`, { ...init, credentials: 'include', headers })
  const body = await response.text()

  if (!response.ok) throw toCommandError(body, response.status)
  return body ? (JSON.parse(body) as T) : ({} as T)
}

/** Call a whitelisted method and unwrap the standard envelope. */
export async function command<T>(method: string, payload?: unknown): Promise<T> {
  const isRead = payload === undefined
  const path = isRead ? `/method/${method}` : `/method/${method}`
  const response = await request<{ message: Envelope<T> | T }>(path, {
    method: isRead ? 'GET' : 'POST',
    body: isRead ? undefined : JSON.stringify(payload),
  })

  const message = response.message as Envelope<T> & T
  return message && typeof message === 'object' && 'data' in message
    ? (message as Envelope<T>).data
    : (message as T)
}

/** Call a read method with query parameters. */
export async function query<T>(method: string, params: Record<string, string | number | undefined> = {}) {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value))
  }
  const suffix = search.toString() ? `?${search}` : ''
  const response = await request<{ message: Envelope<T> | T }>(`/method/${method}${suffix}`)
  const message = response.message as Envelope<T> & T
  return message && typeof message === 'object' && 'data' in message
    ? (message as Envelope<T>).data
    : (message as T)
}

/** Frappe's generic list endpoint, for reading DocTypes directly. */
export async function list<T>(
  doctype: string,
  options: { fields?: string[]; filters?: Record<string, unknown>; orderBy?: string; limit?: number } = {},
): Promise<T[]> {
  const search = new URLSearchParams({
    fields: JSON.stringify(options.fields ?? ['name']),
    limit: String(options.limit ?? 200),
    order_by: options.orderBy ?? 'modified desc',
  })
  if (options.filters) search.set('filters', JSON.stringify(options.filters))
  const response = await request<{ data: T[] }>(`/resource/${encodeURIComponent(doctype)}?${search}`)
  return response.data ?? []
}

export async function login(usr: string, pwd: string) {
  resetCsrf()
  await request('/method/login', { method: 'POST', body: JSON.stringify({ usr, pwd }) })
}

export async function logout() {
  await request('/method/logout', { method: 'POST' })
  resetCsrf()
}

export async function currentUser(): Promise<string> {
  const response = await request<{ message: string }>('/method/frappe.auth.get_logged_user')
  return response.message
}

function toCommandError(body: string, status: number) {
  if (/^\s*<!doctype html|^\s*<html/i.test(body)) {
    return new CommandError(`Request failed with HTTP ${status}.`, 'HTTP_ERROR')
  }
  try {
    const parsed = JSON.parse(body) as {
      code?: string
      field_errors?: CommandError['fieldErrors']
      exception?: string
      exc_type?: string
      _server_messages?: string
      message?: string
    }
    let message = ''
    if (parsed._server_messages) {
      const messages = JSON.parse(parsed._server_messages) as string[]
      const first = messages[0] ? (JSON.parse(messages[0]) as { message?: string }) : undefined
      message = strip(first?.message ?? '')
    }
    if (!message && typeof parsed.message === 'string') message = strip(parsed.message)
    if (!message && parsed.exception) message = strip(parsed.exception)
    return new CommandError(
      message || `Request failed with HTTP ${status}.`,
      parsed.code ?? parsed.exc_type ?? 'HTTP_ERROR',
      parsed.field_errors ?? [],
    )
  } catch {
    return new CommandError(`Request failed with HTTP ${status}.`, 'HTTP_ERROR')
  }
}

function strip(value: string) {
  return value.replace(/<[^>]*>/g, '').trim()
}
