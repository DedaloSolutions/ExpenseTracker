export default defineAppConfig({
  ui: {
    colors: {
      primary: 'petrol',
      neutral: 'slate'
    },
    button: {
      slots: { base: 'rounded-lg font-semibold transition active:scale-[0.97]' },
      // Al passaggio del mouse il testo bianco deve restare leggibile
      compoundVariants: [{ color: 'primary' as const, variant: 'solid' as const, class: 'hover:bg-primary/90 active:bg-primary/90' }]
    },
    // Colori invertiti: un avviso non si deve confondere con i riquadri della pagina
    toast: {
      slots: {
        root: 'bg-inverted ring-0 shadow-xl',
        title: 'text-inverted',
        close: 'text-inverted hover:text-inverted/75'
      },
      variants: {
        color: {
          primary: { icon: 'text-inverted' },
          error: { icon: 'text-inverted' }
        }
      }
    }
  }
})
