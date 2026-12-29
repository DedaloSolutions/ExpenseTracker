<script setup lang="ts">
import { Capacitor } from '@capacitor/core'
import { BackupError } from '#shared/utils/backup-error'

/** Sceglie un file, ne mostra il contenuto e lo importa solo dopo la conferma. */
const props = defineProps<{
  preview: (content: string, targets?: string[]) => Promise<ImportSummary>
  run: (content: string, targets?: string[]) => Promise<ImportSummary>
}>()

const { t } = useI18n()
const format = useFormat()

const input = useTemplateRef('input')
const isOpen = ref(false)
const isDone = ref(false)
const working = ref(false)
const content = ref('')
const summary = ref<ImportSummary | null>(null)
const error = ref('')

// Alcuni gestori di file di Android non riconoscono i JSON e li renderebbero non selezionabili
const accept = Capacitor.isNativePlatform() ? undefined : '.json,application/json'

const hasNews = computed(() => summary.value !== null && summary.value.added + summary.value.updated > 0)
const notes = computed(() => {
  if (!summary.value)
    return []

  const { missing, notes: { withoutAmount, withoutCategory, rounded } } = summary.value
  return Object.entries({ withoutCategory, withoutAmount, rounded, missing })
    .filter(([, count]) => count > 0)
    .map(([key, count]) => t(`backup.${key}`, count))
})

const invalidKeys = { categories: 'invalidCategories', expenses: 'invalidExpenses', planned_expenses: 'invalidPlanned' } as const

function describe(reason: unknown): string {
  if (!(reason instanceof BackupError))
    return t('backup.errors.failed')

  if (reason.kind === 'invalid' && reason.table)
    return t(`backup.errors.${invalidKeys[reason.table]}`, { position: reason.position ?? 0 })

  return t(`backup.errors.${reason.kind}`)
}

const nameOf = (name: string | null) => name || t('spaces.personal')

/** Dove mettere ogni spazio del file: compare solo se c'è davvero una scelta. */
const sources = computed(() => (summary.value?.sources ?? []).map((source) => {
  const { destinations } = summary.value!
  return {
    ...source,
    label: summary.value!.sources.length > 1 ? t('backup.destinationOf', { name: nameOf(source.name) }) : t('backup.destination'),
    hasTarget: destinations.length + summary.value!.sources.length > 2,
    targets: [
      ...destinations.map(({ id, name }) => ({ value: id, label: nameOf(name) })),
      { value: NEW_SPACE, label: source.name === null ? t('backup.newSpace') : t('backup.newSpaceNamed', { name: nameOf(source.name) }) }
    ]
  }
}))

const targets = () => summary.value?.sources.map(({ target }) => target)

async function change(index: number, target: string) {
  const next = targets()!
  next[index] = target
  await execute(content => props.preview(content, next))
}

async function execute(action: (content: string) => Promise<ImportSummary>): Promise<boolean> {
  working.value = true
  error.value = ''

  try {
    summary.value = await action(content.value)
    return true
  } catch (reason) {
    summary.value = null
    error.value = describe(reason)
    return false
  } finally {
    working.value = false
  }
}

async function choose(event: Event) {
  const element = event.target as HTMLInputElement
  const file = element.files?.[0]

  if (!file)
    return

  isDone.value = false
  content.value = await file.text().catch(() => '')
  // Così si può scegliere di nuovo lo stesso file
  element.value = ''
  await execute(content => props.preview(content))
  isOpen.value = true
}

async function confirm() {
  const chosen = targets()
  isDone.value = await execute(content => props.run(content, chosen))
}
</script>

<template>
  <div>
    <input
      ref="input"
      type="file"
      hidden
      data-testid="import-file"
      :accept="accept"
      @change="choose"
    >
    <UButton
      icon="i-lucide-upload"
      color="neutral"
      variant="soft"
      size="xl"
      :label="$t('backup.import')"
      :loading="working && !isOpen"
      @click="input?.click()"
    />

    <AppDialog
      v-model:open="isOpen"
      :title="$t(error ? 'backup.errors.title' : isDone ? 'backup.doneTitle' : 'backup.previewTitle')"
    >
      <div
        v-if="error"
        role="alert"
      >
        <p class="font-medium text-error">
          {{ error }}
        </p>
        <p class="mt-1 text-sm text-muted">
          {{ $t('backup.errors.untouched') }}
        </p>
      </div>

      <div
        v-else-if="summary"
        class="space-y-4"
      >
        <UBadge
          v-if="summary.isLegacy"
          color="neutral"
          variant="soft"
          :label="$t('backup.legacy')"
        />

        <dl class="grid grid-cols-3 gap-3">
          <div
            v-for="[label, value] in [['expenses', summary.expenses], ['categories', summary.categories], ['total', format.money(summary.totalCents)]]"
            :key="label"
          >
            <dt class="text-sm text-muted">
              {{ $t(`backup.${label}`) }}
            </dt>
            <dd class="amount text-lg font-bold break-words text-highlighted">
              {{ value }}
            </dd>
          </div>
        </dl>

        <template v-if="!isDone">
          <template
            v-for="(source, index) in sources"
            :key="index"
          >
            <UFormField
              v-if="source.hasTarget"
              :label="source.label"
            >
              <USelect
                :model-value="source.target"
                :items="source.targets"
                :disabled="working"
                size="lg"
                class="w-full"
                @update:model-value="change(index, $event)"
              />
            </UFormField>
          </template>
        </template>

        <p role="status">
          {{ isDone || hasNews ? $t(isDone ? 'backup.result' : 'backup.effect', { added: summary.added, updated: summary.updated, unchanged: summary.unchanged }) : $t('backup.nothing') }}
        </p>

        <ul
          v-if="notes.length > 0"
          class="space-y-1 text-sm"
        >
          <li
            v-for="note in notes"
            :key="note"
            class="flex gap-2"
          >
            <UIcon
              name="i-lucide-info"
              class="mt-0.5 size-4 shrink-0 text-muted"
            />
            {{ note }}
          </li>
        </ul>

        <p class="text-sm text-muted">
          {{ $t(summary.isLegacy ? 'backup.compare' : 'backup.rule') }}
        </p>

        <details v-if="summary.months.length > 0">
          <summary class="cursor-pointer text-sm font-medium text-highlighted">
            {{ $t('backup.months') }}
          </summary>
          <table class="mt-2 w-full text-sm">
            <thead class="text-left text-muted">
              <tr>
                <th
                  scope="col"
                  class="py-1 font-medium"
                >
                  {{ $t('backup.month') }}
                </th>
                <th
                  scope="col"
                  class="py-1 text-right font-medium"
                >
                  {{ $t('backup.expenses') }}
                </th>
                <th
                  scope="col"
                  class="py-1 text-right font-medium"
                >
                  {{ $t('backup.total') }}
                </th>
              </tr>
            </thead>
            <tbody class="divide-y divide-default">
              <tr
                v-for="{ month, count, totalCents } in summary.months"
                :key="month"
              >
                <th
                  scope="row"
                  class="py-1.5 text-left font-normal first-letter:uppercase"
                >
                  {{ format.month(monthOf(`${month}-01`)) }}
                </th>
                <td class="amount py-1.5 text-right">
                  {{ count }}
                </td>
                <td class="amount py-1.5 text-right">
                  {{ format.money(totalCents) }}
                </td>
              </tr>
            </tbody>
          </table>
        </details>
      </div>

      <template #footer>
        <UButton
          v-if="error || isDone || !hasNews"
          size="lg"
          :label="$t('backup.close')"
          @click="isOpen = false"
        />
        <template v-else>
          <UButton
            color="neutral"
            variant="ghost"
            size="lg"
            :label="$t('backup.cancel')"
            @click="isOpen = false"
          />
          <UButton
            size="lg"
            :label="$t('backup.confirm')"
            :loading="working"
            @click="confirm"
          />
        </template>
      </template>
    </AppDialog>
  </div>
</template>
