<script setup lang="ts">
defineProps<{ title: string }>()

const id = useId()
</script>

<template>
  <section
    :aria-labelledby="id"
    class="rounded-2xl border border-default bg-default p-4 md:p-6"
  >
    <div class="mb-4 flex min-h-8 items-center justify-between gap-3">
      <h2
        :id="id"
        class="font-semibold text-highlighted first-letter:uppercase"
      >
        {{ title }}
      </h2>
      <slot name="actions" />
    </div>
    <slot />
  </section>
</template>
