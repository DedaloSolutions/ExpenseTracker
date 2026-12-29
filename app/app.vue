<script setup lang="ts">
import { en, it } from '@nuxt/ui/locale'

const { locale, localeProperties } = useI18n()
const uiLocale = computed(() => ({ en, it })[locale.value])

useHead({
  htmlAttrs: { lang: () => localeProperties.value.language }
})
</script>

<template>
  <!-- Più stretti dello schermo e a destra: si capisce che sono avvisi e che si chiudono trascinandoli da quel lato -->
  <UApp
    :locale="uiLocale"
    :toaster="{ position: 'top-right', ui: { viewport: 'top-[calc(1rem+var(--safe-top))] right-[calc(1rem+var(--safe-right))] w-[calc(100%-6rem)] max-w-80' } }"
  >
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </UApp>
</template>
