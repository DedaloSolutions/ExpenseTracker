export interface AdminSpace {
  id: string
  name: string
  color: string
  icon: string
  expenses: number
}

export interface AdminDevice {
  id: string
  name: string
  createdAt: number
  lastSeenAt: number | null
  spaces: string[]
}

interface Session {
  token: string
  username: string
  mustChange: boolean
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  body?: object
}

/** Amministrazione del server. La sessione è solo in memoria: ricaricando la pagina si deve accedere di nuovo. */
export function useAdmin() {
  const { t } = useI18n()
  const session = useState<Session | null>('admin-session', () => null)
  const error = useState('admin-error', () => '')
  const spaces = useState<AdminSpace[]>('admin-spaces', () => [])
  const devices = useState<AdminDevice[]>('admin-devices', () => [])

  function close(message = '') {
    session.value = null
    error.value = message
  }

  /** Solleva l'errore originale, per chi deve distinguerne la causa. */
  async function send<T>(path: string, options: RequestOptions = {}): Promise<T> {
    error.value = ''

    try {
      return await $fetch<T>(`/api/admin/${path}`, {
        ...options,
        headers: session.value ? { Authorization: `Bearer ${session.value.token}` } : undefined
      })
    } catch (reason) {
      if ((reason as { statusCode?: number }).statusCode === 401 && session.value)
        close(t('server.sessionExpired'))

      throw reason
    }
  }

  /** Mostra l'errore in cima alla pagina. @returns Se la richiesta è andata a buon fine */
  async function attempt(action: () => Promise<unknown>): Promise<boolean> {
    try {
      await action()
      return true
    } catch (reason) {
      const status = (reason as { statusCode?: number }).statusCode

      if (!error.value)
        error.value = t(status === 401 ? 'server.wrongPassword' : status === 422 ? 'server.wrongCurrentPassword' : status === 429 ? 'sync.errors.tooManyAttempts' : 'sync.errors.server')

      return false
    }
  }

  async function refresh() {
    [spaces.value, devices.value] = await Promise.all([send<AdminSpace[]>('spaces'), send<AdminDevice[]>('devices')])
  }

  async function start(next: Session) {
    session.value = next

    if (!next.mustChange)
      await refresh()
  }

  return {
    session,
    error,
    spaces,
    devices,
    send,
    attempt,
    refresh,
    close,
    login: (username: string, password: string) =>
      attempt(async () => start(await send<Session>('login', { method: 'POST', body: { username, password } }))),
    changeCredentials: (body: { currentPassword: string, username: string, password: string | null }) =>
      attempt(async () => start(await send<Session>('credentials', { method: 'PUT', body })))
  }
}
