export default defineEventHandler(async (event) => {
  const address = assertNotBlocked(event)
  const body = await readBody<{ code?: unknown, name?: unknown }>(event)
  const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 100) : ''

  if (typeof body?.code !== 'string' || !name)
    throw createError({ statusCode: 400, statusMessage: 'Bad Request' })

  const device = useStore().pair(body.code.trim().toUpperCase(), name)

  if (!device) {
    attempts.fail(address)
    throw createError({ statusCode: 401, statusMessage: 'Invalid or expired code' })
  }

  return device
})
