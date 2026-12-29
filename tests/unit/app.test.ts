import { describe, expect, it, vi } from 'vitest'
import en from '../../i18n/locales/en.json'
import italian from '../../i18n/locales/it.json'
import { createBackStack } from '~/utils/back-stack'
import { isAccent, matchLocale } from '~/utils/preferences'

describe('tasto indietro', () => {
  it('chiude prima l\'elemento aperto per ultimo', () => {
    const stack = createBackStack()
    const page = vi.fn()
    const dialog = vi.fn()
    stack.push(page)
    const removeDialog = stack.push(dialog)

    expect(stack.handle()).toBe(true)
    expect(dialog).toHaveBeenCalledOnce()
    expect(page).not.toHaveBeenCalled()

    removeDialog()
    removeDialog()
    stack.handle()
    expect(page).toHaveBeenCalledOnce()
  })

  it('segnala quando non c\'è nulla da chiudere', () => {
    expect(createBackStack().handle()).toBe(false)
  })
})

describe('preferenze', () => {
  it('sceglie la prima lingua disponibile', () => {
    expect(matchLocale(['fr-FR', 'en-US', 'it'], ['it', 'en'], 'it')).toBe('en')
    expect(matchLocale(['fr-FR'], ['it', 'en'], 'it')).toBe('it')
  })

  it('ignora colori sconosciuti', () => {
    expect(isAccent('rose')).toBe(true)
    expect(isAccent('fucsia')).toBe(false)
    expect(isAccent(undefined)).toBe(false)
  })
})

it('le traduzioni hanno le stesse chiavi', () => {
  const keys = (value: object, prefix = ''): string[] =>
    Object.entries(value).flatMap(([key, child]) =>
      typeof child === 'object' ? keys(child, `${prefix}${key}.`) : `${prefix}${key}`)

  expect(keys(en)).toEqual(keys(italian))
})
