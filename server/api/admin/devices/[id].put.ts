/** Cambia gli spazi a cui il dispositivo può accedere. */
export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const spaceIds = parseSpaceIds((await readBody<{ spaces?: unknown }>(event))?.spaces)

  if (!useStore().setAccess(getRouterParam(event, 'id')!, spaceIds))
    throw notFound()

  return sendNoContent(event)
})
