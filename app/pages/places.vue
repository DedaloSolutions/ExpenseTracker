<script setup lang="ts">
const { t } = useI18n()
const { places } = useRepositories()
const { find } = await useCategories()
const { hasReminders } = usePlaces()
const format = useFormat()
const notify = useNotify()

const [{ data: list }, { data: reminders }] = await Promise.all([
  useLiveData('places-list', places.list),
  useLiveData('places-list-reminders', hasReminders)
])
const isConfirming = ref(false)

const change = (action: Promise<unknown>) => action.catch(() => notify.error())

function rename(id: string, event: Event) {
  change(places.update(id, { name: (event.target as HTMLInputElement).value }))
}

// Le posizioni vengono cancellate davvero, quindi qui non c'è "Annulla"
const remove = (id: string) => change(places.remove(id).then(() => notify.success(t('places.deleted'))))

async function removeAll() {
  isConfirming.value = false
  await change(places.removeAll().then(() => notify.success(t('places.deletedAll'))))
}
</script>

<template>
  <div>
    <PageHeader :title="$t('places.title')">
      <UButton
        to="/settings"
        icon="i-lucide-arrow-left"
        color="neutral"
        variant="soft"
        size="lg"
        :label="$t('places.back')"
      />
    </PageHeader>

    <UEmpty
      v-if="!list?.length"
      variant="naked"
      icon="i-lucide-map-pin"
      :title="$t('places.empty')"
      :description="$t('places.emptyHint')"
    />

    <template v-else>
      <ul class="grid items-start gap-4 md:grid-cols-2 md:gap-6 xl:grid-cols-3">
        <li
          v-for="place in list"
          :key="place.id"
        >
          <AppPanel :title="place.name || $t('places.unnamed')">
            <div class="space-y-4">
              <p class="text-sm text-muted">
                {{ $t('places.count', place.expenseCount) }}
                <template v-if="reminders && !place.ignored">
                  · {{ place.expenseCount >= REMINDER_MIN_EXPENSES ? $t('places.ready') : $t('places.needed', REMINDER_MIN_EXPENSES - place.expenseCount) }}
                </template>
              </p>

              <!-- Senza mappe esterne, sono le ultime spese a far capire di che posto si tratta -->
              <ul
                v-if="place.recent.length > 0"
                class="space-y-1 text-sm"
              >
                <li
                  v-for="expense in place.recent"
                  :key="expense.id"
                  class="flex justify-between gap-3"
                >
                  <span class="min-w-0 truncate">{{ format.day(expense.date) }} · {{ expense.note || find(expense.categoryId)?.name }}</span>
                  <span class="amount shrink-0 font-medium text-highlighted">{{ format.money(expense.amountCents) }}</span>
                </li>
              </ul>

              <UFormField :label="$t('places.name')">
                <UInput
                  :model-value="place.name"
                  maxlength="60"
                  size="xl"
                  class="w-full"
                  :placeholder="$t('places.namePlaceholder')"
                  @change="rename(place.id, $event)"
                />
              </UFormField>

              <USwitch
                :model-value="place.ignored"
                size="xl"
                :label="$t('places.ignore')"
                :description="$t('places.ignoreHint')"
                @update:model-value="change(places.update(place.id, { ignored: $event }))"
              />

              <UButton
                icon="i-lucide-trash-2"
                color="error"
                variant="ghost"
                size="lg"
                :label="$t('places.delete')"
                @click="remove(place.id)"
              />
            </div>
          </AppPanel>
        </li>
      </ul>

      <UButton
        class="mt-6"
        icon="i-lucide-trash-2"
        color="error"
        variant="soft"
        size="xl"
        :label="$t('places.deleteAll')"
        @click="isConfirming = true"
      />
    </template>

    <AppDialog
      v-model:open="isConfirming"
      :title="$t('places.deleteAllTitle')"
      :expandable="false"
    >
      <p>{{ $t('places.deleteAllText') }}</p>
      <template #footer>
        <UButton
          color="neutral"
          variant="ghost"
          size="lg"
          :label="$t('backup.cancel')"
          @click="isConfirming = false"
        />
        <UButton
          color="error"
          size="lg"
          :label="$t('actions.delete')"
          @click="removeAll"
        />
      </template>
    </AppDialog>
  </div>
</template>
