import { LEGACY_SPACE_ID, entityTables, plannedSavingColumn, plannedTable } from '#shared/utils/schema'
import type { Database } from './database'

const RANDOM_ID = `lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2)
  || '-a' || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6)))`

const IS_CONNECTED = 'EXISTS (SELECT 1 FROM settings WHERE key = \'sync.connection\' AND value <> \'null\')'

/** Conti, persone e trasferimenti sono esistiti solo in una versione di prova: la migrazione 4 li toglie. */
const spaceTables = [
  // Una colonna aggiunta a una tabella piena non può essere obbligatoria: lo garantisce il codice
  'ALTER TABLE categories ADD COLUMN space_id TEXT REFERENCES spaces(id) DEFERRABLE INITIALLY DEFERRED',
  'ALTER TABLE expenses ADD COLUMN space_id TEXT REFERENCES spaces(id) DEFERRABLE INITIALLY DEFERRED',
  `CREATE TABLE people (
    id TEXT PRIMARY KEY NOT NULL,
    space_id TEXT NOT NULL REFERENCES spaces(id) DEFERRABLE INITIALLY DEFERRED,
    name TEXT NOT NULL CHECK (length(trim(name)) > 0),
    color TEXT NOT NULL,
    share INTEGER NOT NULL CHECK (share >= 0),
    position INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER
  )`,
  `CREATE TABLE accounts (
    id TEXT PRIMARY KEY NOT NULL,
    space_id TEXT NOT NULL REFERENCES spaces(id) DEFERRABLE INITIALLY DEFERRED,
    name TEXT NOT NULL CHECK (length(trim(name)) > 0),
    color TEXT NOT NULL,
    icon TEXT NOT NULL,
    owner_id TEXT REFERENCES people(id) DEFERRABLE INITIALLY DEFERRED,
    position INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER
  )`,
  'ALTER TABLE expenses ADD COLUMN account_id TEXT REFERENCES accounts(id) DEFERRABLE INITIALLY DEFERRED',
  // Quote per persona in JSON; assente se la spesa non è divisa
  'ALTER TABLE expenses ADD COLUMN split TEXT',
  'ALTER TABLE expenses ADD COLUMN generation INTEGER NOT NULL DEFAULT 0',
  `CREATE TABLE transfers (
    id TEXT PRIMARY KEY NOT NULL,
    space_id TEXT NOT NULL REFERENCES spaces(id) DEFERRABLE INITIALLY DEFERRED,
    date TEXT NOT NULL CHECK (date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    amount_cents INTEGER NOT NULL CHECK (typeof(amount_cents) = 'integer' AND amount_cents >= 0),
    note TEXT NOT NULL DEFAULT '',
    from_account_id TEXT REFERENCES accounts(id) DEFERRABLE INITIALLY DEFERRED,
    to_account_id TEXT REFERENCES accounts(id) DEFERRABLE INITIALLY DEFERRED,
    from_person_id TEXT REFERENCES people(id) DEFERRABLE INITIALLY DEFERRED,
    to_person_id TEXT REFERENCES people(id) DEFERRABLE INITIALLY DEFERRED,
    generation INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER
  )`
]

export interface Migration {
  version: number
  statements: string[]
}

/** Le migrazioni già pubblicate non si modificano: per cambiare lo schema se ne aggiunge una nuova. */
export const migrations: Migration[] = [
  {
    version: 1,
    statements: [
      `CREATE TABLE settings (
        key TEXT PRIMARY KEY NOT NULL,
        value TEXT NOT NULL
      )`,
      ...entityTables,
      'CREATE INDEX expenses_date ON expenses(date)',
      'CREATE INDEX expenses_category ON expenses(category_id)'
    ]
  },
  {
    // Versione (updated_at) dell'ultima copia condivisa con il server: se diversa, il record è da inviare
    version: 2,
    statements: ['categories', 'places', 'expenses'].map(table =>
      `ALTER TABLE ${table} ADD COLUMN synced_version INTEGER`)
  },
  {
    // I dati già presenti passano nello spazio "Personale"
    version: 3,
    statements: [
      `CREATE TABLE spaces (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        color TEXT NOT NULL,
        icon TEXT NOT NULL,
        position INTEGER NOT NULL DEFAULT 0,
        is_remote INTEGER NOT NULL DEFAULT 0 CHECK (is_remote IN (0, 1)),
        is_revoked INTEGER NOT NULL DEFAULT 0 CHECK (is_revoked IN (0, 1)),
        cursor INTEGER NOT NULL DEFAULT 0
      )`,
      ...spaceTables,
      'ALTER TABLE people ADD COLUMN synced_version INTEGER',
      'ALTER TABLE accounts ADD COLUMN synced_version INTEGER',
      'ALTER TABLE transfers ADD COLUMN synced_version INTEGER',
      // Se un server è già collegato, i suoi dati sono gli stessi: anche lui li metterà nello spazio con questo ID
      `INSERT INTO spaces (id, name, color, icon, is_remote, cursor)
       SELECT CASE WHEN ${IS_CONNECTED} THEN '${LEGACY_SPACE_ID}' ELSE ${RANDOM_ID} END, '', 'teal', 'user', ${IS_CONNECTED},
         COALESCE((SELECT CAST(value AS INTEGER) FROM settings WHERE key = 'sync.cursor'), 0)`,
      'UPDATE categories SET space_id = (SELECT id FROM spaces)',
      'UPDATE expenses SET space_id = (SELECT id FROM spaces)',
      'DELETE FROM settings WHERE key = \'sync.cursor\'',
      'DROP INDEX expenses_date',
      'CREATE INDEX expenses_space_date ON expenses(space_id, date)',
      'CREATE INDEX expenses_account ON expenses(account_id)',
      'CREATE INDEX transfers_space_date ON transfers(space_id, date)'
    ]
  },
  {
    version: 4,
    statements: [
      // Le spese trasformate in trasferimenti tornano spese: hanno lo stesso ID
      `UPDATE expenses SET
        (date, amount_cents, note) = (SELECT date, amount_cents, note FROM transfers WHERE transfers.id = expenses.id),
        deleted_at = NULL, updated_at = updated_at + 1, generation = generation + 1
       WHERE deleted_at IS NOT NULL AND id IN (SELECT id FROM transfers WHERE deleted_at IS NULL)`,
      // Le versioni di SQLite più vecchie non sanno togliere una colonna: si ricrea la tabella
      `CREATE TABLE new_expenses (
        id TEXT PRIMARY KEY NOT NULL,
        space_id TEXT REFERENCES spaces(id) DEFERRABLE INITIALLY DEFERRED,
        date TEXT NOT NULL CHECK (date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
        amount_cents INTEGER NOT NULL CHECK (typeof(amount_cents) = 'integer' AND amount_cents >= 0),
        note TEXT NOT NULL DEFAULT '',
        category_id TEXT NOT NULL REFERENCES categories(id) DEFERRABLE INITIALLY DEFERRED,
        place_id TEXT REFERENCES places(id) DEFERRABLE INITIALLY DEFERRED,
        generation INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        deleted_at INTEGER,
        synced_version INTEGER
      )`,
      `INSERT INTO new_expenses
       SELECT id, space_id, date, amount_cents, note, category_id, place_id, generation, created_at, updated_at, deleted_at, synced_version FROM expenses`,
      'DROP TABLE expenses',
      'ALTER TABLE new_expenses RENAME TO expenses',
      'CREATE INDEX expenses_space_date ON expenses(space_id, date)',
      'CREATE INDEX expenses_category ON expenses(category_id)',
      'DROP TABLE transfers',
      'DROP TABLE accounts',
      'DROP TABLE people',
      'DELETE FROM settings WHERE key LIKE \'account.last.%\''
    ]
  },
  {
    version: 5,
    statements: [
      plannedTable,
      'ALTER TABLE planned_expenses ADD COLUMN synced_version INTEGER',
      'CREATE INDEX planned_expenses_space ON planned_expenses(space_id, due_date)'
    ]
  },
  {
    version: 6,
    statements: plannedSavingColumn
  }
]

/** Porta il database all'ultima versione. Ogni migrazione è applicata per intero o per niente. */
export async function migrate(database: Database, list: Migration[] = migrations): Promise<void> {
  await database.run('CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY NOT NULL, applied_at INTEGER NOT NULL)')

  for (const { version, statements } of [...list].sort((a, b) => a.version - b.version)) {
    await database.transaction(async (tx) => {
      // Il controllo è nella transazione: un'altra scheda potrebbe averla appena applicata
      if ((await tx.query('SELECT version FROM schema_migrations WHERE version = ?', [version])).length > 0)
        return

      for (const statement of statements)
        await tx.run(statement)

      await tx.run('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)', [version, Date.now()])
    })
  }
}
