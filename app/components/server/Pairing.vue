<script setup lang="ts">
import { renderSVG } from 'uqr'

const { t } = useI18n()
const format = useFormat()
const { error, spaces, devices, send, attempt, refresh } = useAdmin()

const pairing = ref<{ code: string, expiresAt: number } | null>(null)
const address = ref(location.origin)
const chosen = ref<string[]>([])

// Con un solo spazio non c'è nulla da scegliere; quelli eliminati non sono più validi
watch(spaces, (list) => {
  chosen.value = list.length === 1 ? [list[0]!.id] : chosen.value.filter(id => list.some(space => space.id === id))
}, { immediate: true })

// Un codice già creato vale per gli spazi scelti in quel momento
watch(chosen, () => pairing.value = null)

const validAddress = computed(() => parseServerUrl(address.value))
const isLocal = computed(() => /^https?:\/\/(localhost|127\.)/.test(validAddress.value ?? ''))
const qr = computed(() => pairing.value && validAddress.value
  ? `data:image/svg+xml,${encodeURIComponent(renderSVG(createPairingLink(validAddress.value, pairing.value.code), { border: 2 }))}`
  : null)

async function createCode() {
  if (chosen.value.length === 0) {
    error.value = t('server.choosePairSpace')
    return
  }

  await attempt(async () => {
    pairing.value = await send('pairing', { method: 'POST', body: { spaces: chosen.value } })
  })
}

// Mentre il codice è visibile controlla se un dispositivo si è collegato, poi lo nasconde
const timer = setInterval(async () => {
  if (!pairing.value)
    return

  const known = new Set(devices.value.map(({ id }) => id))
  await attempt(refresh)

  if (devices.value.some(({ id }) => !known.has(id)) || Date.now() > (pairing.value?.expiresAt ?? 0))
    pairing.value = null
}, 3000)

onUnmounted(() => clearInterval(timer))
</script>

<template>
  <AppPanel :title="$t('server.pair')">
    <p
      v-if="spaces.length === 0"
      class="text-sm text-muted"
    >
      {{ $t('server.needSpace') }}
    </p>
    <div
      v-else
      class="space-y-4"
    >
      <ServerSpaceChecks
        v-model="chosen"
        :legend="$t('server.pairSpaces')"
      />
      <UFormField
        :label="$t('server.address')"
        :help="isLocal ? $t('server.localAddress') : undefined"
        :error="!validAddress && $t('sync.invalidUrl')"
      >
        <UInput
          v-model="address"
          size="xl"
          class="w-full"
        />
      </UFormField>

      <div
        v-if="pairing"
        class="text-center"
      >
        <img
          v-if="qr"
          :src="qr"
          :alt="$t('server.qr')"
          class="mx-auto w-56 rounded-xl bg-white"
        >
        <p class="mt-3 text-sm text-muted">
          {{ $t('server.manual') }}
        </p>
        <p class="font-mono text-2xl font-bold tracking-widest text-highlighted">
          {{ pairing.code }}
        </p>
        <p class="text-sm text-muted">
          {{ $t('server.expires', { time: format.dateTime(pairing.expiresAt) }) }}
        </p>
      </div>

      <UButton
        icon="i-lucide-qr-code"
        size="xl"
        :label="$t(pairing ? 'server.newCode' : 'server.createCode')"
        loading-auto
        @click="createCode"
      />
    </div>
  </AppPanel>
</template>
