/** Formatta un importo in centesimi, ad esempio 1250 → "12,50 €". */
export function formatMoney(cents: number, locale: string): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR', useGrouping: 'always' }).format(cents / 100)
}

/** Importo senza centesimi, per stime e spazi ridotti. */
export function formatRoundMoney(cents: number, locale: string): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR', maximumFractionDigits: 0, useGrouping: 'always' }).format(cents / 100)
}
