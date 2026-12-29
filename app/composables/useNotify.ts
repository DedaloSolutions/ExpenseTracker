export function useNotify() {
  const toast = useToast()
  const { t } = useI18n()

  return {
    /** Conferma un'azione già eseguita, con la possibilità di annullarla. */
    undoable(title: string, undo: () => Promise<unknown>) {
      const { id } = toast.add({
        title,
        icon: 'i-lucide-check',
        duration: 6000,
        // Su una riga sola: occupa meno spazio e si chiude da solo o trascinandolo
        orientation: 'horizontal',
        close: false,
        actions: [{
          label: t('actions.undo'),
          color: 'neutral',
          variant: 'outline',
          size: 'md',
          onClick: () => {
            toast.remove(id)
            undo().catch(() => toast.add({ title: t('error.save'), color: 'error', icon: 'i-lucide-triangle-alert' }))
          }
        }]
      })
    },
    success: (title: string) => toast.add({ title, icon: 'i-lucide-check', duration: 3000 }),
    error: (title: string = t('error.save')) => toast.add({ title, color: 'error', icon: 'i-lucide-triangle-alert' })
  }
}
