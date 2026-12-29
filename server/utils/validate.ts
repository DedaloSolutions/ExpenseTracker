import { categoryColors, spaceIcons } from '#shared/utils/category-style'
import { isId } from '#shared/utils/sync'
import type { SpaceInput } from './store'

export const badRequest = (statusMessage = 'Bad Request') => createError({ statusCode: 400, statusMessage })

export const notFound = () => createError({ statusCode: 404, statusMessage: 'Not Found' })

export function parseSpaceInput(body: unknown): SpaceInput {
  const { name, color, icon } = (body ?? {}) as Partial<Record<keyof SpaceInput, unknown>>

  if (typeof name !== 'string' || !name.trim() || name.length > 60
    || !(categoryColors as readonly unknown[]).includes(color) || !(spaceIcons as readonly unknown[]).includes(icon))
    throw badRequest()

  return { name: name.trim(), color: color as string, icon: icon as string }
}

export function parseSpaceIds(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > 200 || !value.every(isId))
    throw badRequest()

  return value
}
