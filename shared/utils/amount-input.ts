const MAX_INTEGER_DIGITS = 7

export type AmountKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | ',' | 'backspace'

/** Applica un tasto del tastierino all'importo scritto finora, ignorando quelli non validi. */
export function pressAmountKey(text: string, key: AmountKey): string {
  if (key === 'backspace')
    return text.slice(0, -1)

  if (key === ',')
    return text.includes(',') ? text : `${text || '0'},`

  const [integer = '', decimals] = text.split(',')

  if (decimals !== undefined)
    return decimals.length < 2 ? text + key : text

  if (integer === '0')
    return key

  return integer.length < MAX_INTEGER_DIGITS ? text + key : text
}

/**
 * Converte un importo scritto a mano, con virgola o punto decimale, in centesimi.
 * @returns Null se non è un importo valido
 */
export function parseAmount(text: string): number | null {
  const match = /^(\d{1,7})(?:[.,](\d{0,2}))?$/.exec(text.trim())
  return match ? Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0')) : null
}

/** Centesimi in testo modificabile: 1250 → "12,50". */
export const amountToText = (cents: number, separator = ',') =>
  `${Math.floor(cents / 100)}${separator}${String(cents % 100).padStart(2, '0')}`
