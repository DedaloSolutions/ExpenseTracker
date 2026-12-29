<script setup lang="ts">
/** Conferma una spesa prevista con l'importo pagato davvero. */
const { planned } = defineProps<{ planned: PlannedExpense | null }>()
const open = defineModel<boolean>('open', { required: true })

const { t } = useI18n()
const repositories = useRepositories()
const notify = useNotify()
const format = useFormat()
const today = useToday()

const form = reactive({ amount: '', date: '' })
const submitted = ref(false)
const saving = ref(false)

watch(open, (isOpen) => {
  if (!isOpen || !planned)
    return

  submitted.value = false
  Object.assign(form, { amount: amountToText(planned.amountCents), date: today.value })
})

const errors = computed(() => ({
  amount: parseAmount(form.amount) ? undefined : t(form.amount.trim() ? 'expenses.amountInvalid' : 'expenses.amountRequired'),
  date: isIsoDate(form.date) ? undefined : t('expenses.dateRequired')
}))

const next = computed(() => planned && nextDueDate(planned))

async function save() {
  submitted.value = true

  if (errors.value.amount || errors.value.date)
    return

  saving.value = true
  const paid = planned!

  try {
    const amountCents = parseAmount(form.amount)!
    const { id } = await repositories.planned.pay(paid, { date: form.date, amountCents })
    open.value = false
    notify.undoable(t('expenses.added', { amount: format.money(amountCents) }), () => repositories.planned.revertPayment(paid, id))
  } catch {
    notify.error()
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AppDialog
    v-model:open="open"
    :title="$t('planned.payTitle', { name: planned?.name })"
  >
    <form
      id="pay-form"
      class="space-y-5"
      novalidate
      @submit.prevent="save"
    >
      <UFormField
        :label="$t('planned.paidAmount')"
        :error="submitted && errors.amount"
      >
        <UInput
          v-model="form.amount"
          inputmode="decimal"
          autocomplete="off"
          size="xl"
          class="w-full"
          :ui="{ base: 'amount text-2xl font-bold' }"
        >
          <template #trailing>
            €
          </template>
        </UInput>
      </UFormField>
      <UFormField
        :label="$t('planned.paidDate')"
        :error="submitted && errors.date"
      >
        <UInput
          v-model="form.date"
          type="date"
          size="xl"
          class="w-full"
        />
      </UFormField>
      <p class="text-sm text-muted">
        {{ next ? $t('planned.next', { date: format.shortDay(next) }) : $t('planned.last') }}
      </p>
    </form>
    <template #footer>
      <UButton
        color="neutral"
        variant="ghost"
        size="lg"
        :label="$t('backup.cancel')"
        @click="open = false"
      />
      <UButton
        type="submit"
        form="pay-form"
        size="lg"
        :label="$t('planned.pay')"
        :loading="saving"
      />
    </template>
  </AppDialog>
</template>
