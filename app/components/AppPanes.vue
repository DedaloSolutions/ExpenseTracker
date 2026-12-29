<script setup lang="ts">
/**
 * Dispone fino a tre riquadri in base allo spazio:
 * - mobile: `main` e `list` in colonna, `detail` in un pannello che sale dal basso
 * - tablet: `main` a sinistra; a destra `list` o `detail`
 * - PC: tutti e tre affiancati
 */
defineProps<{ detailTitle: string }>()
const detailOpen = defineModel<boolean>('detailOpen', { required: true })

const isMobile = useIsMobile()
</script>

<template>
  <div class="grid grid-cols-1 items-start gap-4 md:grid-cols-2 md:gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)]">
    <div>
      <slot name="main" />
    </div>
    <div :class="{ 'md:max-xl:hidden': detailOpen }">
      <slot name="list" />
    </div>
    <AppDialog
      v-if="isMobile"
      v-model:open="detailOpen"
      :title="detailTitle"
    >
      <slot name="detail" />
    </AppDialog>
    <AppPanel
      v-else
      :title="detailTitle"
      :class="detailOpen ? 'max-xl:animate-[slide-in_200ms_ease-out]' : 'max-xl:hidden'"
    >
      <template
        v-if="detailOpen"
        #actions
      >
        <UButton
          icon="i-lucide-x"
          color="neutral"
          variant="ghost"
          size="lg"
          :aria-label="$t('expenses.closeDetail')"
          @click="detailOpen = false"
        />
      </template>
      <slot name="detail" />
    </AppPanel>
  </div>
</template>
