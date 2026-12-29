/** Formattazione di importi e date nella lingua scelta. */
export function useFormat() {
  const { localeProperties } = useI18n()
  const language = computed(() => localeProperties.value.language!)

  const date = (iso: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(language.value, options).format(isoToDate(iso))

  return {
    language,
    money: (cents: number) => formatMoney(cents, language.value),
    roundMoney: (cents: number) => formatRoundMoney(cents, language.value),
    day: (iso: string) => date(iso, { weekday: 'long', day: 'numeric', month: 'long' }),
    /** @param today Se la data è vicina a questo giorno, l'anno è superfluo */
    shortDay: (iso: string, today?: string) =>
      date(iso, { day: 'numeric', month: 'short', year: today && Math.abs(monthsBetween(today, iso)) < 11 ? undefined : 'numeric' }),
    month: (month: Month) => date(`${monthKey(month)}-01`, { month: 'long', year: 'numeric' }),
    monthName: (month: Month, style: 'long' | 'short' = 'long') => date(`${monthKey(month)}-01`, { month: style }),
    weekday: (iso: string) => date(iso, { weekday: 'short' }),
    dateTime: (time: number) => new Intl.DateTimeFormat(language.value, { dateStyle: 'medium', timeStyle: 'short' }).format(time)
  }
}
