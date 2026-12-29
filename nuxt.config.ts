import { recordIcons } from './shared/utils/category-style'

// La build normale produce l'app statica per Capacitor; questa aggiunge API e amministrazione
const isServer = process.env.BUILD_TARGET === 'server'
// App statica con dati inventati, da pubblicare come vetrina
const isDemo = process.env.BUILD_TARGET === 'demo'
const suffix = isServer ? '-server' : isDemo ? '-demo' : ''

export default defineNuxtConfig({
  modules: ['@nuxt/ui', '@nuxtjs/i18n', '@nuxt/eslint'],

  // L'app gira interamente sul dispositivo: nessun rendering lato server
  ssr: false,

  devtools: { enabled: true },

  app: {
    head: {
      title: 'ExpenseTracker',
      viewport: 'width=device-width, initial-scale=1, viewport-fit=cover',
      meta: [{ name: 'description', content: 'Le tue spese su telefono, tablet e PC: funziona offline e i dati restano tuoi.' }],
      link: [{ rel: 'icon', type: 'image/svg+xml', href: `${process.env.NUXT_APP_BASE_URL ?? '/'}icon.svg` }]
    },
    pageTransition: { name: 'page', mode: 'out-in' }
  },

  css: ['~/assets/css/main.css'],

  ui: {
    // Il font è incluso nel progetto: niente richieste a servizi esterni
    fonts: false
  },

  runtimeConfig: {
    public: { isDemo, isServer, isPwa: false }
  },

  // Cartelle separate, così le build non si sovrascrivono
  buildDir: `.nuxt${suffix}`,

  compatibilityDate: '2026-12-01',

  nitro: suffix ? { output: { dir: `.output${suffix}` } } : {},

  typescript: {
    strict: true
  },

  hooks: {
    'pages:extend'(pages) {
      // Nell'app statica non c'è nessun server da amministrare
      if (!isServer && process.env.NODE_ENV === 'production')
        pages.splice(pages.findIndex(({ path }) => path === '/server'), 1)
    }
  },

  eslint: {
    config: {
      stylistic: {
        commaDangle: 'never',
        braceStyle: '1tbs'
      }
    }
  },

  i18n: {
    strategy: 'no_prefix',
    defaultLocale: 'it',
    // La lingua viene scelta e salvata dal plugin delle preferenze
    detectBrowserLanguage: false,
    locales: [
      { code: 'it', language: 'it-IT', name: 'Italiano', file: 'it.json' },
      { code: 'en', language: 'en-GB', name: 'English', file: 'en.json' }
    ]
  },

  icon: {
    // Le icone usate finiscono nel bundle, così funzionano anche offline
    provider: 'none',
    fallbackToApi: false,
    serverBundle: false,
    clientBundle: {
      scan: true,
      icons: recordIcons.map(icon => `lucide:${icon}`),
      sizeLimitKb: 512
    }
  }
})
