<script setup lang="ts">
/** Aggiunge una spesa prevista o modifica quella indicata. */
const { planned } = defineProps<{ planned: PlannedExpense | null }>()
const open = defineModel<boolean>('open', { required: true })

const { t } = useI18n()
const repositories = useRepositories()
const notify = useNotify()
const today = useToday()
const { active, find, usage } = await useCategories()

const form = reactive({ name: '', amount: '', categoryId: undefined as string | undefined, dueDate: '', repeatMonths: 12 })
const submitted = ref(false)
const saving = ref(false)

watch(open, (isOpen) => {
  if (!isOpen)
    return

  submitted.value = false
  Object.assign(form, planned
    ? { ...planned, amount: amountToText(planned.amountCents) }
    : { name: '', amount: '', categoryId: undefined, dueDate: today.value, repeatMonths: 12 })
})

const errors = computed(() => ({
  name: form.name.trim() ? undefined : t('categories.nameRequired'),
  amount: parseAmount(form.amount) ? undefined : t(form.amount.trim() ? 'expenses.amountInvalid' : 'expenses.amountRequired'),
  category: form.categoryId ? undefined : t('planned.categoryRequired'),
  date: isIsoDate(form.dueDate) ? undefined : t('expenses.dateRequired')
}))

const choices = computed(() => {
  // Una categoria eliminata resta collegata alle sue previsioni
  const current = planned && find(planned.categoryId)
  return current && current.deletedAt !== null ? [...active.value, current] : active.value
})

const repeatOptions = computed(() => [...new Set([...repeatChoices, form.repeatMonths])]
  .sort((a, b) => a - b)
  .map(months => ({ value: months, label: repeatLabel(t, months) })))

async function save() {
  submitted.value = true

  if (Object.values(errors.value).some(Boolean))
    return

  saving.value = true

  const input = {
    name: form.name,
    amountCents: parseAmount(form.amount)!,
    categoryId: form.categoryId!,
    dueDate: form.dueDate,
    repeatMonths: form.repeatMonths
  }

  try {
    await (planned ? repositories.planned.update(planned.id, input) : repositories.planned.create(input))
    open.value = false
  } catch {
    notify.error()
  } finally {
    saving.value = false
  }
}

async function remove() {
  const { id } = planned!

  try {
    await repositories.planned.remove(id)
    open.value = false
    notify.undoable(t('planned.removed'), () => repositories.planned.restore(id))
  } catch {
    notify.error()
  }
}
</script>

<template>
  <AppDialog
    v-model:open="open"
    :title="$t(planned ? 'planned.edit' : 'planned.addTitle')"
  >
    <div v-if="choices.length === 0">
      <p class="mb-3 text-sm text-muted">
        {{ $t('categories.needed') }}
      </p>
      <SuggestedCategoriesButton />
    </div>

    <form
      v-else
      id="planned-form"
      class="space-y-5"
      novalidate
      @submit.prevent="save"
    >
      <UFormField
        :label="$t('categories.name')"
        :error="submitted && errors.name"
      >
        <UInput
          v-model="form.name"
          maxlength="60"
          size="xl"
          class="w-full"
          :placeholder="$t('planned.namePlaceholder')"
        />
      </UFormField>
      <UFormField
        :label="$t('planned.estimate')"
        :hint="$t('planned.estimateHint')"
        :error="submitted && errors.amount"
      >
        <UInput
          v-model="form.amount"
          inputmode="decimal"
          autocomplete="off"
          size="xl"
          class="w-full"
        >
          <template #trailing>
            €
          </template>
        </UInput>
      </UFormField>
      <UFormField
        :label="$t('expenses.category')"
        :error="submitted && errors.category"
      >
        <CategoryPicker
          :categories="choices"
          :usage="usage"
          :selected-id="form.categoryId"
          @pick="form.categoryId = $event"
        />
      </UFormField>
      <div class="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <UFormField
          :label="$t('planned.dueDate')"
          :error="submitted && errors.date"
        >
          <UInput
            v-model="form.dueDate"
            type="date"
            size="xl"
            class="w-full"
          />
        </UFormField>
        <UFormField :label="$t('planned.repeat')">
          <USelect
            v-model="form.repeatMonths"
            :items="repeatOptions"
            size="xl"
            class="w-full"
          />
        </UFormField>
      </div>
    </form>

    <template #footer>
      <UButton
        v-if="planned"
        color="error"
        variant="ghost"
        size="xl"
        icon="i-lucide-trash-2"
        class="mr-auto"
        :label="$t('actions.delete')"
        @click="remove"
      />
      <UButton
        v-if="choices.length > 0"
        type="submit"
        form="planned-form"
        size="xl"
        :label="$t('actions.save')"
        :loading="saving"
      />
    </template>
  </AppDialog>
</template>
