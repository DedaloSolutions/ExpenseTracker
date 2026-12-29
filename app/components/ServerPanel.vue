<script setup lang="ts">
import { Capacitor } from '@capacitor/core'
import { SyncError } from '~/sync/errors'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const notify = useNotify()
const { ensure } = usePermissions()
const { state, status, sync, connect, disconnect } = useSync()

const { list } = useSpaces()
const merge = useTemplateRef('merge')
const hasSpaces = computed(() => list.value.some(({ isRemote }) => isRemote))

const canScan = Capacitor.isNativePlatform()
// L'app web distribuita dal server si collega di solito a quello stesso server
const form = reactive({ url: useRuntimeConfig().public.isServer ? location.origin : '', code: '', name: t(canScan ? 'sync.phone' : 'sync.browser') })
const error = ref('')
const connecting = ref(false)

/** Compila il modulo: il collegamento parte solo dopo la conferma dell'utente. */
function fill(link: string): boolean {
  const pairing = parsePairingLink(link)

  if (pairing)
    Object.assign(form, pairing)

  return pairing !== null
}

// Il QR contiene un link: aperto con la fotocamera del telefono porta direttamente qui
watch(() => route.hash, (hash) => {
  if (hash.startsWith('#pair=')) {
    fill(location.origin + route.path + hash)
    router.replace({ hash: '' })
  }
}, { immediate: true })

async function scan() {
  error.value = ''

  if (await ensure('camera') !== 'granted')
    return

  try {
    const { CapacitorBarcodeScanner, CapacitorBarcodeScannerTypeHint } = await import('@capacitor/barcode-scanner')
    const { ScanResult } = await CapacitorBarcodeScanner.scanBarcode({ hint: CapacitorBarcodeScannerTypeHint.QR_CODE })

    if (ScanResult && !fill(ScanResult))
      error.value = t('sync.invalidQr')
  } catch {
    // Scansione annullata o fotocamera negata: resta l'inserimento manuale
  }
}

async function submit() {
  // Si può anche incollare l'intero link nel campo dell'indirizzo
  fill(form.url)
  const url = parseServerUrl(form.url)
  error.value = !url ? t('sync.invalidUrl') : !form.code.trim() ? t('sync.codeRequired') : ''

  if (error.value || !url)
    return

  connecting.value = true

  try {
    await connect(url, form.code.trim().toUpperCase(), form.name.trim() || t('sync.browser'))
    form.code = ''
    notify.success(t('sync.connected'))
    await nextTick()
    await merge.value?.propose()
  } catch (reason) {
    error.value = t(`sync.errors.${reason instanceof SyncError ? reason.kind : 'server'}`)
  } finally {
    connecting.value = false
  }
}
</script>

<template>
  <AppPanel :title="$t('sync.title')">
    <div
      v-if="state.url"
      class="space-y-4"
    >
      <div>
        <p class="font-medium break-all text-highlighted">
          {{ state.url }}
        </p>
        <p
          class="mt-1 text-sm"
          :class="status.isError ? 'text-error' : 'text-muted'"
        >
          {{ status.text }}
        </p>
      </div>
      <p
        v-if="!hasSpaces && !state.syncing && !state.error"
        class="text-sm font-medium"
      >
        {{ $t('sync.noSpaces') }}
      </p>
      <MergeSpaces ref="merge" />
      <p class="text-sm text-muted">
        {{ $t('sync.disconnectHint') }}
      </p>
      <div class="flex flex-wrap gap-2">
        <UButton
          icon="i-lucide-refresh-cw"
          size="xl"
          :label="$t('sync.now')"
          :loading="state.syncing"
          @click="sync()"
        />
        <UButton
          color="neutral"
          variant="ghost"
          size="xl"
          :label="$t('sync.disconnect')"
          loading-auto
          @click="disconnect"
        />
      </div>
    </div>

    <form
      v-else
      class="space-y-4"
      novalidate
      @submit.prevent="submit"
    >
      <p class="text-sm text-muted">
        {{ $t('sync.intro') }}
      </p>
      <UButton
        v-if="canScan"
        type="button"
        icon="i-lucide-qr-code"
        size="xl"
        block
        :label="$t('sync.scan')"
        @click="scan"
      />
      <UFormField :label="$t('sync.address')">
        <UInput
          v-model="form.url"
          type="text"
          inputmode="url"
          autocapitalize="none"
          autocomplete="off"
          placeholder="https://"
          size="xl"
          class="w-full"
        />
      </UFormField>
      <div class="grid gap-4 sm:grid-cols-2 md:grid-cols-1 xl:grid-cols-2">
        <UFormField :label="$t('sync.code')">
          <UInput
            v-model="form.code"
            autocapitalize="characters"
            autocomplete="off"
            size="xl"
            class="w-full"
            :ui="{ base: 'uppercase tracking-widest' }"
          />
        </UFormField>
        <UFormField :label="$t('sync.deviceName')">
          <UInput
            v-model="form.name"
            maxlength="100"
            size="xl"
            class="w-full"
          />
        </UFormField>
      </div>
      <p
        v-if="error"
        role="alert"
        class="text-sm font-medium text-error"
      >
        {{ error }}
      </p>
      <UButton
        type="submit"
        size="xl"
        :label="$t('sync.connect')"
        :loading="connecting"
      />
    </form>
  </AppPanel>
</template>
