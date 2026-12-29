import { useMediaQuery } from '@vueuse/core'

/** Vero sugli schermi in cui le finestre salgono dal basso. */
export const useIsMobile = () => useMediaQuery('(width < 48rem)')
