<script setup lang="ts">
const { active } = await useCategories()

const open = ref(false)
const editing = ref<Category | null>(null)

function edit(category: Category | null) {
  editing.value = category
  open.value = true
}
</script>

<template>
  <div>
    <PageHeader
      :title="$t('nav.categories')"
      spaced
    >
      <UButton
        v-if="active.length > 0"
        icon="i-lucide-plus"
        size="lg"
        :label="$t('categories.add')"
        @click="edit(null)"
      />
    </PageHeader>

    <ul
      v-if="active.length > 0"
      class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3"
    >
      <li
        v-for="category in active"
        :key="category.id"
      >
        <RecordCard
          :name="category.name"
          :color="category.color"
          :icon="category.icon"
          @edit="edit(category)"
        />
      </li>
    </ul>

    <AppPanel
      v-else
      :title="$t('categories.list')"
    >
      <UEmpty
        variant="naked"
        icon="i-lucide-tags"
        :title="$t('categories.empty')"
        :description="$t('categories.emptyHint')"
      >
        <template #actions>
          <SuggestedCategoriesButton />
          <UButton
            color="neutral"
            variant="ghost"
            size="xl"
            :label="$t('categories.add')"
            @click="edit(null)"
          />
        </template>
      </UEmpty>
    </AppPanel>

    <CategoryDialog
      v-model:open="open"
      :category="editing"
    />
  </div>
</template>
