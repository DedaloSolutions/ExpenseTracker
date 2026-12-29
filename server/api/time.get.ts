export default defineEventHandler((): TimeResponse => ({ now: Date.now(), protocol: SYNC_PROTOCOL }))
