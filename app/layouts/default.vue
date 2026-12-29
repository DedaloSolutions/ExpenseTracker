<script setup lang="ts">
const quickAdd = useQuickAdd()
const route = useRoute()
/** Su mobile il pulsante + sta solo nella pagina iniziale. */
const hasAddButton = computed(() => route.path === '/')

const links = [
  { to: '/', label: 'nav.expenses', icon: 'i-lucide-calendar-days' },
  { to: '/overview', label: 'nav.overview', icon: 'i-lucide-chart-pie' },
  { to: '/categories', label: 'nav.categories', icon: 'i-lucide-tags' },
  { to: '/settings', label: 'nav.settings', icon: 'i-lucide-settings' }
]
</script>

<template>
  <div class="min-h-dvh md:grid md:grid-cols-[auto_minmax(0,1fr)]">
    <a
      href="#content"
      class="fixed top-2 left-2 z-50 -translate-y-20 rounded-lg bg-inverted px-4 py-2 text-inverted focus:translate-y-0"
    >{{ $t('nav.skip') }}</a>

    <!-- Un solo menu: barra in basso, laterale compatto o laterale completo -->
    <nav
      :aria-label="$t('nav.label')"
      class="fixed inset-x-0 bottom-0 z-40 border-t border-default bg-default pr-(--safe-right) pb-(--safe-bottom) pl-(--safe-left)
        md:sticky md:inset-auto md:top-0 md:h-dvh md:w-24 md:border-t-0 md:border-r md:pt-(--safe-top) md:pr-0
        xl:w-60"
    >
      <div class="hidden items-center justify-center gap-3 px-5 pt-6 pb-8 md:flex xl:justify-start">
        <AppLogo class="size-9 shrink-0" />
        <span class="hidden text-lg font-bold tracking-tight text-highlighted xl:inline">ExpenseTracker</span>
      </div>

      <div class="hidden px-3 pb-4 md:block">
        <UButton
          icon="i-lucide-plus"
          size="xl"
          block
          :aria-label="$t('expenses.add')"
          @click="quickAdd.open"
        >
          <span class="hidden xl:inline">{{ $t('expenses.add') }}</span>
        </UButton>
      </div>

      <ul class="grid grid-cols-4 md:grid-cols-1 md:gap-1 md:px-2 xl:px-3">
        <li
          v-for="link in links"
          :key="link.to"
        >
          <NuxtLink
            :to="link.to"
            class="group flex min-h-16 flex-col items-center justify-center gap-1 rounded-lg text-xs font-medium text-muted outline-primary transition-colors
              hover:text-highlighted focus-visible:outline-2 focus-visible:-outline-offset-2 aria-[current=page]:font-semibold aria-[current=page]:text-primary
              md:aria-[current=page]:bg-primary/10 xl:min-h-11 xl:flex-row xl:justify-start xl:gap-3 xl:px-3 xl:text-sm"
          >
            <UIcon
              :name="link.icon"
              class="size-6 group-aria-[current=page]:animate-[pop_250ms_ease-out] xl:size-5"
            />
            {{ $t(link.label) }}
          </NuxtLink>
        </li>
      </ul>

      <SyncStatus class="absolute inset-x-3 bottom-[calc(1rem+var(--safe-bottom))] hidden md:flex" />
    </nav>

    <main
      id="content"
      tabindex="-1"
      class="pt-(--safe-top) pr-(--safe-right) pl-(--safe-left) outline-none md:pb-(--safe-bottom) md:pl-0"
      :class="hasAddButton ? 'pb-[calc(9rem+var(--safe-bottom))]' : 'pb-[calc(5rem+var(--safe-bottom))]'"
    >
      <div class="mx-auto max-w-[100rem] px-4 py-6 md:px-6 md:py-8 xl:px-10">
        <DemoBanner v-if="$config.public.isDemo" />
        <UpdateBanner />
        <RevokedSpaces />
        <slot />
      </div>
    </main>

    <Transition name="pop">
      <UButton
        v-if="hasAddButton"
        icon="i-lucide-plus"
        :aria-label="$t('expenses.add')"
        class="fixed right-[calc(1rem+var(--safe-right))] bottom-[calc(5rem+var(--safe-bottom))] z-40 size-14 justify-center rounded-2xl shadow-lg md:hidden"
        :ui="{ leadingIcon: 'size-7' }"
        @click="quickAdd.open"
      />
    </Transition>

    <QuickAdd />
    <PermissionDialog />
  </div>
</template>
