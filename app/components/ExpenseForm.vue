<script setup lang="ts">
const { expense } = defineProps<{ expense: Expense }>()
const emit = defineEmits<{ saved: [], removed: [] }>()
const dirty = defineModel<boolean>('dirty', { default: false })

const { t } = useI18n()
const { expenses } = useRepositories()
const notify = useNotify()
const { active, find, usage } = await useCategories()
const { usable } = useSpaces()

const initial = () => ({
  amount: amountToText(expense.amountCents),
  date: expense.date,
  categoryId: expense.categoryId,
  note: expense.note
})

const form = reactive(initial())
const saving = ref(false)
const submitted = ref(false)

const original = ref(JSON.stringify(initial()))
const isDirty = computed(() => JSON.stringify(form) !== original.value)
watch(isDirty, value => dirty.value = value, { immediate: true })

// Se la spesa cambia altrove aggiorno il modulo, ma senza cancellare ciò che si sta scrivendo
watch(() => expense, () => {
  if (!isDirty.value)
    Object.assign(form, initial())
  original.value = JSON.stringify(initial())
})

const isMoving = ref(false)

const errors = computed(() => ({
  amount: parseAmount(form.amount) ? undefined : t(form.amount.trim() ? 'expenses.amountInvalid' : 'expenses.amountRequired'),
  date: isIsoDate(form.date) ? undefined : t('expenses.dateRequired')
}))

const choices = computed(() => {
  const current = find(expense.categoryId)
  return current && current.deletedAt !== null ? [...active.value, current] : active.value
})

async function save() {
  submitted.value = true

  if (errors.value.amount || errors.value.date)
    return

  saving.value = true

  try {
    await expenses.update(expense.id, {
      amountCents: parseAmount(form.amount)!,
      date: form.date,
      categoryId: form.categoryId,
      note: form.note.trim()
    })
    dirty.value = false
    notify.success(t('actions.saved'))
    emit('saved')
  } catch {
    notify.error()
  } finally {
    saving.value = false
  }
}

async function remove() {
  try {
    await expenses.remove(expense.id)
    dirty.value = false
    notify.undoable(t('expenses.removed'), () => expenses.restore(expense.id))
    emit('removed')
  } catch {
    notify.error()
  }
}
</script>

<template>
  <form
    class="space-y-5"
    novalidate
    @submit.prevent="save"
  >
    <UFormField
      :label="$t('expenses.amount')"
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

    <UFormField :label="$t('expenses.category')">
      <CategoryPicker
        :categories="choices"
        :usage="usage"
        :selected-id="form.categoryId"
        @pick="form.categoryId = $event"
      />
    </UFormField>

    <UFormField
      :label="$t('expenses.date')"
      :error="submitted && errors.date"
    >
      <UInput
        v-model="form.date"
        type="date"
        size="xl"
        class="w-full"
      />
    </UFormField>

    <UFormField :label="$t('expenses.note')">
      <UTextarea
        v-model="form.note"
        :rows="2"
        autoresize
        size="xl"
        class="w-full"
      />
    </UFormField>

    <div
      v-if="usable.length > 1"
    >
      <UButton
        type="button"
        icon="i-lucide-folder-input"
        color="neutral"
        variant="ghost"
        :label="$t('spaces.move')"
        :disabled="isDirty"
        @click="isMoving = true"
      />
    </div>

    <!-- Su mobile resta in vista anche se il modulo è più alto dello schermo -->
    <div class="flex justify-between gap-3 border-default bg-default max-md:sticky max-md:bottom-0 max-md:z-10 max-md:-mx-4 max-md:-mb-4 max-md:border-t max-md:p-4 max-md:sm:-mx-6 max-md:sm:-mb-6 max-md:sm:px-6">
      <UButton
        type="button"
        color="error"
        variant="ghost"
        size="xl"
        icon="i-lucide-trash-2"
        :label="$t('actions.delete')"
        @click="remove"
      />
      <UButton
        type="submit"
        size="xl"
        :label="$t('actions.save')"
        :loading="saving"
        :disabled="!isDirty"
      />
    </div>
  </form>

  <MoveDialog
    v-model:open="isMoving"
    :expense="expense"
    @moved="$emit('removed')"
  />
</template>
