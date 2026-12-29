<script setup lang="ts">
import { usePreferredReducedMotion, useSwipe } from '@vueuse/core'

/** Contenuto che segue il dito e cambia periodo con uno scorrimento orizzontale. */
const { contentKey } = defineProps<{ contentKey: string }>()
const emit = defineEmits<{ previous: [], next: [] }>()

const THRESHOLD = 60

const area = useTemplateRef('area')
const content = useTemplateRef('content')
const motion = usePreferredReducedMotion()

const { isSwiping, lengthX, lengthY } = useSwipe(area, {
  threshold: 10,
  onSwipeEnd() {
    if (Math.abs(lengthX.value) < THRESHOLD || Math.abs(lengthX.value) < Math.abs(lengthY.value) * 1.5)
      return

    if (lengthX.value > 0)
      emit('next')
    else
      emit('previous')
  }
})

const offset = computed(() => isSwiping.value && Math.abs(lengthX.value) > Math.abs(lengthY.value) ? -lengthX.value * 0.5 : 0)

// Il nuovo periodo entra dal lato giusto, anche quando si usano le frecce o l'elenco
watch(() => contentKey, (value, previous) => {
  if (motion.value !== 'reduce')
    content.value?.animate(
      [{ opacity: 0, transform: `translateX(${value > previous ? 24 : -24}px)` }, {}],
      { duration: 180, easing: 'ease-out' }
    )
}, { flush: 'post' })
</script>

<template>
  <div
    ref="area"
    class="touch-pan-y overflow-x-clip"
  >
    <div
      ref="content"
      :class="{ 'transition-transform duration-200': !isSwiping }"
      :style="{ transform: offset ? `translateX(${offset}px)` : undefined, opacity: offset ? 1 - Math.min(0.5, Math.abs(offset) / 300) : undefined }"
    >
      <slot />
    </div>
  </div>
</template>
