export default defineEventHandler(async (event) => {
  const address = assertNotBlocked(event)
  const body = await readBody<{ username?: unknown, password?: unknown }>(event)

  if (typeof body?.username !== 'string' || typeof body.password !== 'string')
    throw badRequest()

  const session = await login(body.username.trim(), body.password)

  if (!session) {
    attempts.fail(address)
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized' })
  }

  return session
})
