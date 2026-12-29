export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const spaceIds = parseSpaceIds((await readBody<{ spaces?: unknown }>(event))?.spaces)
  const known = useStore().spaces().map(({ id }) => id)

  if (spaceIds.length === 0 || !spaceIds.every(id => known.includes(id)))
    throw badRequest()

  return useStore().createPairingCode(spaceIds)
})
