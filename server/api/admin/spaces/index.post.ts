export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  return useStore().createSpace(parseSpaceInput(await readBody(event)))
})
