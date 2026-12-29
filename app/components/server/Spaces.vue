<script setup lang="ts">
const { t } = useI18n()
const notify = useNotify()
const { spaces, send, attempt, refresh } = useAdmin()

const isOpen = ref(false)
const isDeleting = ref(false)
const editing = ref<AdminSpace | null>(null)
const form = reactive({ name: '', color: 'blue', icon: 'house' })
const submitted = ref(false)
const typedName = ref('')

function edit(space: AdminSpace | null) {
  editing.value = space
  Object.assign(form, { name: space?.name ?? '', color: space?.color ?? 'blue', icon: space?.icon ?? 'house' })
  submitted.value = false
  isDeleting.value = false
  typedName.value = ''
  isOpen.value = true
}

async function save() {
  submitted.value = true

  if (!form.name.trim())
    return

  const path = editing.value ? `spaces/${editing.value.id}` : 'spaces'

  if (await attempt(async () => {
    await send(path, { method: editing.value ? 'PUT' : 'POST', body: { ...form } })
    await refresh()
  }))
    isOpen.value = false
}

async function remove() {
  const { id, name } = editing.value!

  if (await attempt(async () => {
    await send(`spaces/${id}`, { method: 'DELETE', body: { name } })
    await refresh()
  })) {
    isOpen.value = false
    notify.success(t('server.spaceDeleted'))
  }
}

const download = ({ id, name }: AdminSpace) => attempt(async () => {
  const { content } = await send<{ content: string }>(`spaces/${id}/export`)
  await saveFile(`expensetracker-${name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-')}-${toIsoDate(new Date())}.json`, content)
})
</script>

<template>
  <AppPanel :title="$t('server.spaces')">
    <p class="mb-4 text-sm text-muted">
      {{ $t('server.spacesHint') }}
    </p>
    <ul
      v-if="spaces.length > 0"
      class="mb-4 space-y-2"
    >
      <li
        v-for="space in spaces"
        :key="space.id"
      >
        <RecordCard
          :name="space.name"
          :color="space.color"
          :icon="space.icon"
          :detail="$t('server.spaceExpenses', space.expenses)"
          :aria-label="$t('server.editSpaceNamed', { name: space.name })"
          @edit="edit(space)"
        />
      </li>
    </ul>
    <UEmpty
      v-else
      variant="naked"
      icon="i-lucide-layers"
      :title="$t('server.noSpaces')"
      :description="$t('server.noSpacesHint')"
    />
    <UButton
      icon="i-lucide-plus"
      size="xl"
      :label="$t('server.addSpace')"
      @click="edit(null)"
    />

    <AppDialog
      v-model:open="isOpen"
      :title="$t(isDeleting ? 'server.deleteSpace' : editing ? 'server.editSpace' : 'server.addSpace')"
    >
      <form
        v-if="isDeleting && editing"
        id="space-form"
        class="space-y-4"
        @submit.prevent="remove"
      >
        <p>{{ $t('server.deleteSpaceText') }}</p>
        <UButton
          type="button"
          icon="i-lucide-download"
          color="neutral"
          variant="soft"
          size="xl"
          :label="$t('server.exportSpace')"
          loading-auto
          @click="download(editing)"
        />
        <UFormField :label="$t('server.deleteSpaceConfirm', { name: editing.name })">
          <UInput
            v-model="typedName"
            autocomplete="off"
            size="xl"
            class="w-full"
          />
        </UFormField>
      </form>

      <form
        v-else
        id="space-form"
        class="space-y-6"
        novalidate
        @submit.prevent="save"
      >
        <div class="flex items-end gap-3">
          <CategoryIcon
            :color="form.color"
            :icon="form.icon"
            class="size-12"
          />
          <UFormField
            :label="$t('categories.name')"
            :error="submitted && !form.name.trim() && $t('categories.nameRequired')"
            class="flex-1"
          >
            <UInput
              v-model="form.name"
              maxlength="60"
              size="xl"
              class="w-full"
            />
          </UFormField>
        </div>
        <StylePicker
          v-model:color="form.color"
          v-model:icon="form.icon"
          :icons="spaceIcons"
        />
      </form>

      <template #footer>
        <template v-if="isDeleting">
          <UButton
            color="neutral"
            variant="ghost"
            size="xl"
            :label="$t('backup.cancel')"
            @click="isDeleting = false"
          />
          <UButton
            type="submit"
            form="space-form"
            color="error"
            size="xl"
            :label="$t('server.deleteSpace')"
            :disabled="typedName.trim() !== editing?.name"
          />
        </template>
        <template v-else>
          <UButton
            v-if="editing"
            color="error"
            variant="ghost"
            size="xl"
            icon="i-lucide-trash-2"
            class="mr-auto"
            :label="$t('actions.delete')"
            @click="isDeleting = true"
          />
          <UButton
            type="submit"
            form="space-form"
            size="xl"
            :label="$t('actions.save')"
          />
        </template>
      </template>
    </AppDialog>
  </AppPanel>
</template>
