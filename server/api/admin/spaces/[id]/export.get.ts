export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const content = useStore().exportSpace(getRouterParam(event, 'id')!)

  if (!content)
    throw notFound()

  return { content }
})
