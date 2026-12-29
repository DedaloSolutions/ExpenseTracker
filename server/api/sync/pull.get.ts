export default defineEventHandler((event) => {
  const query = getQuery(event)
  const spaceId = requireSpace(event, query.space)
  const cursor = Number(query.cursor)

  if (!Number.isSafeInteger(cursor) || cursor < 0)
    throw badRequest()

  return useStore().pull(spaceId, cursor)
})
