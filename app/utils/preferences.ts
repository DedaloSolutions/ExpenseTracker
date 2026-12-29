/** Colori principali disponibili: i nomi corrispondono alle palette di Tailwind o di main.css. */
export const accents = ['petrol', 'indigo', 'violet', 'rose', 'amber', 'emerald'] as const
export type Accent = typeof accents[number]

export const isAccent = (value: unknown): value is Accent =>
  accents.includes(value as Accent)

/** Prima lingua del dispositivo tra quelle disponibili. */
export function matchLocale<T extends string>(languages: readonly string[], available: readonly T[], fallback: T): T {
  for (const language of languages) {
    const match = available.find(code => code === language.toLowerCase().split('-')[0])

    if (match)
      return match
  }

  return fallback
}
