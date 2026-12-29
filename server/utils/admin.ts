import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import type { H3Event } from 'h3'

const SESSION_DURATION = 30 * 60_000
const DEFAULT_USERNAME = 'admin'
const DEFAULT_PASSWORD = 'admin'
export const MINIMUM_PASSWORD_LENGTH = 10
const MAXIMUM_PASSWORD_LENGTH = 200

// In memoria: un riavvio del server chiude tutte le sessioni
const sessions = new Map<string, { expiresAt: number, passwordHash: string }>()

/** Protegge password e codici di collegamento dai tentativi a raffica. */
export const attempts = createAttemptLimiter(10, 5 * 60_000)

// Lento di proposito: rende impraticabile provare molte password se qualcuno copia il database
const derive = (password: string, salt: Buffer) => new Promise<Buffer>((resolve, reject) =>
  scrypt(password.normalize('NFC').slice(0, MAXIMUM_PASSWORD_LENGTH), salt, 32, { N: 32_768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (error, key) =>
    error ? reject(error) : resolve(key)))

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  return `${salt.toString('base64')}:${(await derive(password, salt)).toString('base64')}`
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [salt, expected] = stored.split(':').map(part => Buffer.from(part, 'base64'))
  return timingSafeEqual(await derive(password, salt!), expected!)
}

let initializing: Promise<AdminCredentials> | undefined

/**
 * Al primo avvio valgono admin/admin, da cambiare subito, oppure la password che chi usava già il server
 * aveva impostato con ADMIN_PASSWORD. Da quel momento conta solo ciò che è nel database.
 */
async function credentials(): Promise<AdminCredentials> {
  const store = useStore()

  return store.admin() ?? await (initializing ??= (async () => {
    const inherited = process.env.ADMIN_PASSWORD ?? ''
    const isStrong = inherited.length >= MINIMUM_PASSWORD_LENGTH
    const initial = { username: DEFAULT_USERNAME, passwordHash: await hashPassword(isStrong ? inherited : DEFAULT_PASSWORD), mustChange: !isStrong }
    store.setAdmin(initial)
    return initial
  })().finally(() => initializing = undefined))
}

export function assertNotBlocked(event: H3Event): string {
  const address = getRequestIP(event) ?? 'unknown'

  if (attempts.isBlocked(address))
    throw createError({ statusCode: 429, statusMessage: 'Too Many Requests' })

  return address
}

function openSession(passwordHash: string): string {
  for (const [token, { expiresAt }] of sessions)
    if (expiresAt <= Date.now())
      sessions.delete(token)

  const token = randomBytes(32).toString('base64url')
  sessions.set(token, { expiresAt: Date.now() + SESSION_DURATION, passwordHash })
  return token
}

export interface AdminSession {
  token: string
  username: string
  mustChange: boolean
}

/** @returns Null se username o password sono sbagliati, senza dire quale dei due */
export async function login(username: string, password: string): Promise<AdminSession | null> {
  const admin = await credentials()
  // Verificata comunque, altrimenti il tempo di risposta rivelerebbe se lo username esiste
  const isValid = await verifyPassword(password, admin.passwordHash)

  return isValid && username === admin.username
    ? { token: openSession(admin.passwordHash), username, mustChange: admin.mustChange }
    : null
}

/**
 * Cambia username e, se indicata, password. Tutte le altre sessioni vengono chiuse.
 * @returns Null se la password attuale è sbagliata
 */
export async function changeCredentials(currentPassword: string, username: string, password: string | null): Promise<AdminSession | null> {
  if (!await verifyPassword(currentPassword, (await credentials()).passwordHash))
    return null

  const passwordHash = await hashPassword(password ?? currentPassword)
  useStore().setAdmin({ username, passwordHash, mustChange: false })
  sessions.clear()
  return { token: openSession(passwordHash), username, mustChange: false }
}

/** @param options.allowInitial Con la password iniziale si può solo cambiarla */
export async function requireAdmin(event: H3Event, { allowInitial = false } = {}): Promise<AdminCredentials> {
  const session = sessions.get(bearerToken(event))
  const admin = await credentials()

  // Se le credenziali sono state cambiate o recuperate, la sessione non vale più
  if (!session || session.expiresAt <= Date.now() || session.passwordHash !== admin.passwordHash)
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized' })

  if (admin.mustChange && !allowInitial)
    throw createError({ statusCode: 403, statusMessage: 'Password change required' })

  return admin
}
