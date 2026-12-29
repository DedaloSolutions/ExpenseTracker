<script setup lang="ts">
import { TransitionPresets, usePreferredReducedMotion, useTransition } from '@vueuse/core'

const { cents } = defineProps<{ cents: number }>()

const { localeProperties } = useI18n()
const motion = usePreferredReducedMotion()

const animated = useTransition(() => cents, {
  duration: 400,
  easing: TransitionPresets.easeOutCubic,
  disabled: computed(() => motion.value === 'reduce')
})

const format = (value: number) => formatMoney(Math.round(value), localeProperties.value.language!)
</script>

<template>
  <span class="amount">
    <!-- Lo screen reader legge solo il valore finale -->
    <span class="sr-only">{{ format(cents) }}</span>
    <span aria-hidden="true">{{ format(animated) }}</span>
  </span>
</template>
