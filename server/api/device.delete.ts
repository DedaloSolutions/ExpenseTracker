/** Il dispositivo si scollega da solo. */
export default defineEventHandler((event) => {
  useStore().revoke(requireDevice(event).id)
  return sendNoContent(event)
})
