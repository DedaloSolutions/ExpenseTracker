/**
 * ID di un record portato in un altro spazio, sempre lo stesso a parità di spazio e record.
 * Così categorie suggerite, import e spostamenti ripetuti su più dispositivi non creano doppioni,
 * e lo stesso file può entrare in due spazi senza conflitti.
 */
export function scopedId(spaceId: string, id: string): string {
  const mask = spaceId.replaceAll('-', '')
  let position = 0

  return id.replace(/[0-9a-f]/g, (digit) => {
    const mixed = parseInt(digit, 16) ^ parseInt(mask[position]!, 16)
    // Le cifre 12 e 16 indicano versione e variante dell'UUID
    const result = position === 12 ? 4 : position === 16 ? (mixed & 3) | 8 : mixed
    position++
    return result.toString(16)
  })
}
