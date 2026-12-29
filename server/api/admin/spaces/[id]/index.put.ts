export default defineEventHandler(async (event) => {
  await requireAdmin(event)

  if (!useStore().updateSpace(getRouterParam(event, 'id')!, parseSpaceInput(await readBody(event))))
    throw notFound()

  return sendNoContent(event)
})
