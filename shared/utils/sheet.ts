export interface SheetLimits {
  /** Altezza del contenuto */
  natural: number
  /** Altezza massima: uguale a `natural` se il pannello non si può ingrandire */
  full: number
}

/** Pixel al millisecondo oltre i quali conta la direzione del gesto, non la distanza. */
const FLICK = 0.5
const CLOSE_DISTANCE = 120

/** Posizione del pannello mentre lo si trascina di `delta` pixel, positivi verso il basso. */
export function dragSheet(delta: number, isExpanded: boolean, { natural, full }: SheetLimits): { height: number, offset: number } {
  const height = (isExpanded ? full : natural) - delta
  return { height: Math.min(full, Math.max(natural, height)), offset: Math.max(0, natural - height) }
}

/** Dove va il pannello quando lo si lascia. */
export function releaseSheet(
  { height, offset }: { height: number, offset: number },
  velocity: number,
  isExpanded: boolean,
  { natural, full }: SheetLimits
): 'closed' | 'natural' | 'full' {
  if (offset > 0)
    return velocity > FLICK || (velocity > -FLICK && offset > Math.min(CLOSE_DISTANCE, natural * 0.3)) ? 'closed' : 'natural'

  if (full <= natural)
    return 'natural'

  if (Math.abs(velocity) > FLICK)
    return velocity < 0 ? 'full' : 'natural'

  // Basta un quarto della strada per cambiare posizione
  return (height - natural) / (full - natural) > (isExpanded ? 0.75 : 0.25) ? 'full' : 'natural'
}
