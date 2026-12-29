/** Spazi a cui il dispositivo può accedere. */
export default defineEventHandler((event): SpacesResponse => useStore().deviceSpaces(requireDevice(event).id))
