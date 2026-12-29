/** Il nome va riscritto: insieme allo spazio si perdono tutti i suoi dati. */
export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const id = getRouterParam(event, 'id')!
  const space = useStore().spaces().find(item => item.id === id)

  if (!space)
    throw notFound()

  if ((await readBody<{ name?: unknown }>(event))?.name !== space.name)
    throw badRequest('The name does not match')

  useStore().deleteSpace(id)
  return sendNoContent(event)
})
