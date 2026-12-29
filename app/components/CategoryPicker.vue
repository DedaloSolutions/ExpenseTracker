<script setup lang="ts">
/** Caselle con le categorie più usate; le altre si aprono con una ricerca. */
const { categories, usage, selectedId } = defineProps<{
  categories: Category[]
  usage: Map<string, number>
  selectedId?: string
}>()
const emit = defineEmits<{ pick: [id: string] }>()

const isMobile = useIsMobile()
const root = useTemplateRef('root')
const isOpen = ref(false)
const query = ref('')

const shortlist = computed(() => shortlistCategories(categories, usage, selectedId))
const hasMore = computed(() => shortlist.value.length < categories.length)
const isSearching = computed(() => isOpen.value && hasMore.value)
const visible = computed(() => isSearching.value ? searchCategories(categories, query.value) : shortlist.value)

async function toggle(open: boolean) {
  isOpen.value = open
  query.value = ''
  await nextTick()
  root.value?.scrollIntoView({ block: open && isMobile.value ? 'start' : 'nearest' })
}

function pick(id: string) {
  isOpen.value = false
  query.value = ''
  emit('pick', id)
}

/** Invio sceglie l'unico risultato, senza inviare il modulo che contiene la ricerca. */
function pickOnly() {
  if (visible.value.length === 1)
    pick(visible.value[0]!.id)
}

const tile = 'flex cursor-pointer flex-col items-center gap-1 rounded-xl p-2 text-xs font-medium outline-primary transition active:scale-95 focus-visible:outline-2'
</script>

<template>
  <div
    ref="root"
    role="group"
    :aria-label="$t('expenses.category')"
    class="scroll-mt-4"
  >
    <div
      v-if="isSearching"
      class="mb-2 flex gap-2"
    >
      <UInput
        v-model="query"
        icon="i-lucide-search"
        size="xl"
        class="grow"
        autocomplete="off"
        enterkeyhint="search"
        :placeholder="$t('categories.search')"
        :aria-label="$t('categories.search')"
        @keydown.enter.prevent="pickOnly"
      />
      <UButton
        icon="i-lucide-chevron-up"
        color="neutral"
        variant="ghost"
        size="xl"
        :aria-label="$t('categories.showFewer')"
        @click="toggle(false)"
      />
    </div>

    <div class="grid grid-cols-4 gap-1">
      <button
        v-for="category in visible"
        :key="category.id"
        type="button"
        :class="[tile, category.id === selectedId ? 'bg-primary/10 text-primary ring-2 ring-inset ring-primary' : 'hover:bg-elevated']"
        :aria-pressed="selectedId === undefined ? undefined : category.id === selectedId"
        @click="pick(category.id)"
      >
        <CategoryIcon
          :color="category.color"
          :icon="category.icon"
        />
        <span class="w-full truncate text-center">{{ category.name }}</span>
      </button>
      <button
        v-if="hasMore && !isSearching"
        type="button"
        :class="[tile, 'text-muted hover:bg-elevated']"
        aria-expanded="false"
        @click="toggle(true)"
      >
        <span class="grid size-10 place-items-center rounded-xl bg-elevated">
          <UIcon
            name="i-lucide-ellipsis"
            class="size-5"
          />
        </span>
        <span>{{ $t('categories.showMore') }}</span>
      </button>
    </div>

    <p
      v-if="visible.length === 0"
      role="status"
      class="py-4 text-center text-sm text-muted"
    >
      {{ $t('categories.noMatch') }}
    </p>
  </div>
</template>
