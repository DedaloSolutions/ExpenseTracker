import { BackupError } from '#shared/utils/backup-error'

export default defineEventHandler(async (event) => {
  await requireAdmin(event)

  const body = await readBody<{ content?: unknown, dryRun?: unknown, targets?: unknown }>(event)
  const targets = body?.targets

  if (typeof body?.content !== 'string' || typeof body.dryRun !== 'boolean'
    || !(targets === undefined || (Array.isArray(targets) && targets.every(target => typeof target === 'string'))))
    throw badRequest()

  try {
    return useStore().import(body.content, { dryRun: body.dryRun, targets })
  } catch (error) {
    if (error instanceof BackupError)
      throw createError({ statusCode: 422, statusMessage: 'Invalid backup', data: { kind: error.kind, table: error.table, position: error.position } })

    // Lo spazio scelto è stato eliminato nel frattempo
    throw error instanceof TypeError ? badRequest() : error
  }
})
