export default defineEventHandler(async (event) => {
  const address = assertNotBlocked(event)
  const { mustChange } = await requireAdmin(event, { allowInitial: true })
  const body = await readBody<{ currentPassword?: unknown, username?: unknown, password?: unknown }>(event)
  const username = typeof body?.username === 'string' ? body.username.trim() : ''
  const password = body?.password ?? null

  const isValid = typeof body?.currentPassword === 'string' && username && username.length <= 60
    && (password === null ? !mustChange : typeof password === 'string' && password.length >= MINIMUM_PASSWORD_LENGTH && password.length <= 200)

  if (!isValid)
    throw badRequest()

  const session = await changeCredentials(body.currentPassword as string, username, password as string | null)

  // Non 401, che indica una sessione scaduta
  if (!session) {
    attempts.fail(address)
    throw createError({ statusCode: 422, statusMessage: 'Wrong password' })
  }

  return session
})
