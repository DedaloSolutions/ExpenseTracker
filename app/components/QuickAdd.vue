<script setup lang="ts">
import { useEventListener } from '@vueuse/core'

/** Importo, categoria, salva. Data e nota sono facoltative. */
const { t } = useI18n()
const { expenses, places } = useRepositories()
const { isOpen, suggestedDate, placeId, spaceId: suggestedSpace } = useQuickAdd()
const { current, usable, nameOf } = useSpaces()
const spaceId = ref(current.value.id)
const { active, usage } = await useCategories(spaceId)
const { locate, afterSave } = usePlaces()
const today = useToday()
const format = useFormat()
const notify = useNotify()

const amount = ref('')
const date = ref('')
const note = ref('')
const categoryId = ref<string>()
const submitted = ref(false)
const amountDisplay = useTemplateRef('amountDisplay')
const saving = ref(false)

const keys: AmountKey[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'backspace']

// Aperta da un promemoria: propone il luogo e l'ultima categoria usata lì
const { data: place } = await useLiveData('quick-add-place', async () => placeId.value ? places.get(placeId.value) : null, [placeId])
const usual = computed(() => active.value.find(({ id }) => id === place.value?.recent[0]?.categoryId))

const errors = computed(() => ({
  amount: submitted.value && !parseAmount(amount.value),
  category: submitted.value && !categoryId.value
}))

const spaces = computed(() => usable.value.map(space => ({ value: space.id, label: nameOf(space), icon: `i-lucide-${space.icon}` })))

// Un promemoria riapre lo spazio usato lì l'ultima volta
watch([isOpen, place], () => {
  if (!isOpen.value)
    return

  const wanted = place.value?.recent[0]?.spaceId ?? suggestedSpace.value ?? current.value.id
  spaceId.value = usable.value.some(({ id }) => id === wanted) ? wanted : usable.value[0]?.id ?? current.value.id
}, { immediate: true })

let position: Promise<Position | null> = Promise.resolve(null)

watch(isOpen, (open) => {
  if (!open)
    return

  // Cercata mentre si scrive l'importo, così è già pronta al salvataggio
  position = placeId.value ? Promise.resolve(null) : locate()

  amount.value = ''
  note.value = ''
  submitted.value = false
  categoryId.value = usual.value?.id
  date.value = suggestedDate.value ?? today.value
}, { immediate: true })

function press(key: AmountKey) {
  amount.value = pressAmountKey(amount.value, key)
}

// Il luogo può arrivare dopo l'apertura; cambiando spazio, la categoria scelta non vale più
watch([usual, active], () => {
  if (!active.value.some(({ id }) => id === categoryId.value))
    categoryId.value = usual.value?.id
})

// Tastiera fisica, tranne quando si scrive in un campo
useEventListener('keydown', (event) => {
  if (!isOpen.value || event.ctrlKey || event.metaKey || event.altKey || (event.target as HTMLElement).matches('input, textarea'))
    return

  const key = { '.': ',', 'Backspace': 'backspace' }[event.key] ?? event.key

  if (keys.includes(key as AmountKey)) {
    event.preventDefault()
    press(key as AmountKey)
  }
})

async function save() {
  submitted.value = true
  const amountCents = parseAmount(amount.value)

  if (!amountCents)
    amountDisplay.value?.scrollIntoView({ block: 'center' })

  if (!amountCents || !categoryId.value || saving.value)
    return

  saving.value = true

  try {
    const expense = await expenses.create({
      amountCents,
      categoryId: categoryId.value,
      date: isIsoDate(date.value) ? date.value : today.value,
      note: note.value.trim()
    })
    isOpen.value = false
    afterSave(expense, { position, placeId: placeId.value })
    notify.undoable(t('expenses.added', { amount: format.money(amountCents) }), () => expenses.remove(expense.id))
  } catch {
    notify.error()
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AppDialog
    v-model:open="isOpen"
    :title="$t('expenses.add')"
  >
    <p
      v-if="place?.name"
      class="mb-2 flex items-center justify-center gap-1.5 text-sm font-medium text-muted"
    >
      <UIcon
        name="i-lucide-map-pin"
        class="size-4"
      />
      {{ place.name }}
    </p>

    <output
      ref="amountDisplay"
      class="amount block text-center text-5xl font-bold"
      :class="amount ? 'text-highlighted' : 'text-dimmed'"
      :aria-label="$t('expenses.amount')"
    >{{ amount || '0' }} €</output>
    <p
      role="status"
      class="mt-1 min-h-6 text-center text-sm"
      :class="errors.amount ? 'font-medium text-error' : 'text-muted'"
    >
      {{ errors.amount ? $t('expenses.amountRequired') : $t('expenses.quickHint') }}
    </p>

    <div class="mt-3 space-y-2">
      <UInput
        v-model="date"
        type="date"
        icon="i-lucide-calendar"
        size="lg"
        class="w-full"
        :aria-label="$t('expenses.date')"
      />
      <UTextarea
        v-model="note"
        icon="i-lucide-pencil-line"
        :rows="1"
        autoresize
        size="lg"
        class="w-full"
        :placeholder="$t('expenses.note')"
        :aria-label="$t('expenses.note')"
      />
      <USelect
        v-if="spaces.length > 1"
        v-model="spaceId"
        :items="spaces"
        :icon="spaces.find(({ value }) => value === spaceId)?.icon"
        size="lg"
        class="w-full"
        :aria-label="$t('spaces.label')"
      />
    </div>

    <div class="mt-3 grid grid-cols-3 gap-2">
      <UButton
        v-for="key in keys"
        :key="key"
        color="neutral"
        variant="soft"
        block
        class="amount h-12 text-xl"
        :aria-label="key === 'backspace' ? $t('expenses.backspace') : undefined"
        @click="press(key)"
      >
        <UIcon
          v-if="key === 'backspace'"
          name="i-lucide-delete"
          class="size-6"
        />
        <template v-else>
          {{ key }}
        </template>
      </UButton>
    </div>

    <CategoryPicker
      v-if="active.length > 0"
      :key="spaceId"
      class="mt-4"
      :categories="active"
      :usage="usage"
      :selected-id="categoryId"
      @pick="categoryId = $event"
    />
    <div
      v-else
      class="mt-4 text-center"
    >
      <p class="mb-3 text-sm text-muted">
        {{ $t('categories.needed') }}
      </p>
      <SuggestedCategoriesButton :space-id="spaceId" />
    </div>
    <p
      v-if="errors.category && active.length > 0"
      role="alert"
      class="mt-2 text-sm text-error"
    >
      {{ $t('planned.categoryRequired') }}
    </p>

    <template
      v-if="active.length > 0"
      #footer
    >
      <UButton
        size="xl"
        :label="$t('actions.save')"
        :loading="saving"
        @click="save"
      />
    </template>
  </AppDialog>
</template>
