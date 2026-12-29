<script setup lang="ts">
/** Sposta una spesa in un altro spazio, scegliendo la categoria corrispondente. */
const { expense } = defineProps<{ expense: Expense }>()
const emit = defineEmits<{ moved: [] }>()
const open = defineModel<boolean>('open', { required: true })

const { t } = useI18n()
const { expenses } = useRepositories()
const notify = useNotify()
const { usable, find: findSpace, nameOf } = useSpaces()

const targets = computed(() => usable.value.filter(({ id }) => id !== expense.spaceId))
const spaceId = ref('')
const categoryId = ref<string>()
const working = ref(false)

const { active, find } = await useCategories(spaceId)

watch(open, (isOpen) => {
  if (isOpen)
    spaceId.value = targets.value[0]?.id ?? ''
})

watch([open, spaceId, active], () => {
  if (!open.value || active.value.some(({ id }) => id === categoryId.value))
    return

  const name = find(expense.categoryId)?.name.trim().toLowerCase()
  categoryId.value = active.value.find(category => category.name.trim().toLowerCase() === name)?.id
})

async function move() {
  working.value = true

  try {
    const { id } = await expenses.move(expense.id, categoryId.value!)
    open.value = false
    emit('moved')
    notify.undoable(t('spaces.moved'), () => expenses.revertMove(expense.id, id))
  } catch {
    notify.error()
  } finally {
    working.value = false
  }
}
</script>

<template>
  <AppDialog
    v-model:open="open"
    :title="$t('spaces.moveTitle')"
  >
    <div class="space-y-4">
      <UFormField :label="$t('spaces.label')">
        <USelect
          v-model="spaceId"
          :items="targets.map(space => ({ value: space.id, label: nameOf(space), icon: `i-lucide-${space.icon}` }))"
          size="xl"
          class="w-full"
        />
      </UFormField>
      <UFormField
        v-if="active.length > 0"
        :label="$t('expenses.category')"
      >
        <USelect
          v-model="categoryId"
          :items="active.map(({ id, name }) => ({ value: id, label: name }))"
          size="xl"
          class="w-full"
        />
      </UFormField>
      <div v-else-if="spaceId">
        <p class="mb-3 text-sm text-muted">
          {{ $t('categories.needed') }}
        </p>
        <SuggestedCategoriesButton :space-id="spaceId" />
      </div>
      <p
        v-if="findSpace(spaceId)"
        class="text-sm text-muted"
      >
        {{ $t('spaces.moveHint', { from: nameOf(findSpace(expense.spaceId)!), to: nameOf(findSpace(spaceId)!) }) }}
      </p>
    </div>
    <template #footer>
      <UButton
        color="neutral"
        variant="ghost"
        size="lg"
        :label="$t('backup.cancel')"
        @click="open = false"
      />
      <UButton
        size="lg"
        :label="$t('spaces.moveTitle')"
        :disabled="!categoryId"
        :loading="working"
        @click="move"
      />
    </template>
  </AppDialog>
</template>
