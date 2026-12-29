<script setup lang="ts">
/** Finestra che su mobile è un pannello che sale dal basso. Si chiude anche con il tasto indietro di Android. */
const { title, expandable = true } = defineProps<{
  title: string
  description?: string
  /** Su mobile si può trascinare a tutto schermo: superfluo per le semplici conferme */
  expandable?: boolean
}>()

const open = defineModel<boolean>('open', { required: true })
useBackHandler(open, () => open.value = false)

// Un avviso rimasto dall'azione precedente coprirebbe la finestra
const toast = useToast()
watch(open, isOpen => isOpen && toast.clear())

const heading = useTemplateRef('heading')
const content = computed(() => heading.value?.closest<HTMLElement>('[data-slot=content]') ?? null)
const { isExpanded } = useSheet(content, {
  isOpen: () => open.value,
  close: () => open.value = false,
  isExpandable: () => expandable
})
</script>

<template>
  <UModal
    v-model:open="open"
    :title="title"
    :description="description"
    :ui="{
      content: ['sheet', isExpanded && 'sheet-expanded'],
      footer: 'justify-end'
    }"
  >
    <template #title>
      <span ref="heading">{{ title }}</span>
    </template>
    <template #body>
      <slot />
    </template>
    <template
      v-if="$slots.footer"
      #footer
    >
      <slot name="footer" />
    </template>
  </UModal>
</template>
