export default defineEventHandler(async (event) => {
  requireDevice(event)

  const body = await readBody<{ space?: unknown, changes?: unknown, cursor?: unknown }>(event)
  const spaceId = requireSpace(event, body?.space)

  if (!Array.isArray(body?.changes) || body.changes.length > SYNC_PAGE_SIZE || !Number.isSafeInteger(body.cursor))
    throw badRequest()

  try {
    return useStore().push(spaceId, body.changes.map(parseChange), body.cursor as number)
  } catch (error) {
    const isInvalid = error instanceof TypeError || /constraint/i.test(String(error))
    throw isInvalid ? badRequest('Invalid changes') : error
  }
})
