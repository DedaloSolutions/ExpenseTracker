import type { Database } from './database'
import { createBackupRepository } from './repositories/backup'
import { createCategoryRepository } from './repositories/categories'
import { createExpenseRepository } from './repositories/expenses'
import { createPlaceRepository } from './repositories/places'
import { createPlannedRepository } from './repositories/planned'
import { createSettingsRepository } from './repositories/settings'
import { createSpaceRepository } from './repositories/spaces'

export function createRepositories(database: Database) {
  return {
    backup: createBackupRepository(database),
    categories: createCategoryRepository(database),
    expenses: createExpenseRepository(database),
    places: createPlaceRepository(database),
    planned: createPlannedRepository(database),
    settings: createSettingsRepository(database),
    spaces: createSpaceRepository(database)
  }
}

export type Repositories = ReturnType<typeof createRepositories>
