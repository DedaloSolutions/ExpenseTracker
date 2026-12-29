export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  useStore().revoke(getRouterParam(event, 'id')!)
  return sendNoContent(event)
})
