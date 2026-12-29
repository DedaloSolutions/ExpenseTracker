type Translate = (key: string, named: { count: number }, plural: number) => string

/** "Mai", "Ogni mese", "Ogni 6 mesi", "Ogni anno"… */
export function repeatLabel(t: Translate, months: number): string {
  if (months === 0)
    return t('planned.never', { count: 0 }, 0)

  const isYearly = months % 12 === 0
  const count = isYearly ? months / 12 : months
  return t(isYearly ? 'planned.everyYears' : 'planned.everyMonths', { count }, count)
}
