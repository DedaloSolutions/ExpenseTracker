<script setup lang="ts">
/** Crea una categoria o modifica quella indicata. */
const { category } = defineProps<{ category: Category | null }>()
const open = defineModel<boolean>('open', { required: true })

const { t } = useI18n()
const { categories, expenses } = useRepositories()
const notify = useNotify()
const { active } = await useCategories()
const { current } = useSpaces()

const KEEP = 'keep'
const form = reactive({ name: '', color: 'teal', icon: 'tag' })
const submitted = ref(false)
const deleting = ref(false)
const usedBy = ref(0)
const destination = ref(KEEP)

watch(open, (isOpen) => {
  if (!isOpen)
    return

  Object.assign(form, { name: category?.name ?? '', color: category?.color ?? 'teal', icon: category?.icon ?? 'tag' })
  submitted.value = false
  deleting.value = false
  destination.value = KEEP
})

const destinations = computed(() => [
  { value: KEEP, label: t('categories.keepExpenses') },
  ...active.value.filter(({ id }) => id !== category?.id).map(({ id, name }) => ({ value: id, label: t('categories.moveTo', { name }) }))
])

async function save() {
  submitted.value = true

  if (!form.name.trim())
    return

  try {
    await (category ? categories.update(category.id, { ...form }) : categories.create(current.value.id, { ...form }))
    open.value = false
  } catch {
    notify.error()
  }
}

async function remove() {
  const { id } = category!

  try {
    // Con delle spese collegate chiedo prima cosa farne
    if (!deleting.value && (usedBy.value = await expenses.countByCategory(id)) > 0) {
      deleting.value = true
      return
    }

    if (deleting.value && destination.value !== KEEP) {
      await categories.remove(id, { moveExpensesTo: destination.value })
      notify.success(t('categories.removed'))
    } else {
      await categories.remove(id)
      notify.undoable(t('categories.removed'), () => categories.restore(id))
    }

    open.value = false
  } catch {
    notify.error()
  }
}
</script>

<template>
  <AppDialog
    v-model:open="open"
    :title="$t(deleting ? 'categories.deleteTitle' : category ? 'categories.edit' : 'categories.add')"
  >
    <div
      v-if="deleting"
      class="space-y-4"
    >
      <p>{{ $t('categories.usedBy', usedBy) }}</p>
      <USelect
        v-model="destination"
        :items="destinations"
        size="xl"
        class="w-full"
        :aria-label="$t('categories.destination')"
      />
    </div>

    <form
      v-else
      id="category-form"
      class="space-y-6"
      novalidate
      @submit.prevent="save"
    >
      <div class="flex items-end gap-3">
        <CategoryIcon
          :color="form.color"
          :icon="form.icon"
          class="size-12"
        />
        <UFormField
          :label="$t('categories.name')"
          :error="submitted && !form.name.trim() && $t('categories.nameRequired')"
          class="flex-1"
        >
          <UInput
            v-model="form.name"
            maxlength="60"
            size="xl"
            class="w-full"
          />
        </UFormField>
      </div>

      <StylePicker
        v-model:color="form.color"
        v-model:icon="form.icon"
        :icons="categoryIcons"
      />
    </form>

    <template #footer>
      <UButton
        v-if="category"
        color="error"
        :variant="deleting ? 'solid' : 'ghost'"
        size="xl"
        icon="i-lucide-trash-2"
        :label="$t('actions.delete')"
        :class="{ 'mr-auto': !deleting }"
        @click="remove"
      />
      <UButton
        v-if="!deleting"
        type="submit"
        form="category-form"
        size="xl"
        :label="$t('actions.save')"
      />
    </template>
  </AppDialog>
</template>
