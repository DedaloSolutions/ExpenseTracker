/**
 * Tabelle iniziali, uguali sul dispositivo e sul server.
 * Fanno parte di migrazioni già applicate: non vanno modificate.
 */
export const entityTables = [
  `CREATE TABLE categories (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL CHECK (length(trim(name)) > 0),
    color TEXT NOT NULL,
    icon TEXT NOT NULL,
    position INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER
  )`,
  `CREATE TABLE places (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    latitude REAL NOT NULL CHECK (latitude BETWEEN -90 AND 90),
    longitude REAL NOT NULL CHECK (longitude BETWEEN -180 AND 180),
    radius_meters INTEGER NOT NULL CHECK (radius_meters > 0),
    ignored INTEGER NOT NULL DEFAULT 0 CHECK (ignored IN (0, 1)),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER
  )`,
  `CREATE TABLE expenses (
    id TEXT PRIMARY KEY NOT NULL,
    date TEXT NOT NULL CHECK (date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    amount_cents INTEGER NOT NULL CHECK (typeof(amount_cents) = 'integer' AND amount_cents >= 0),
    note TEXT NOT NULL DEFAULT '',
    category_id TEXT NOT NULL REFERENCES categories(id) DEFERRABLE INITIALLY DEFERRED,
    place_id TEXT REFERENCES places(id) DEFERRABLE INITIALLY DEFERRED,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER
  )`
]

/**
 * Spazio in cui finiscono i dati già condivisi con un server che non conosceva gli spazi:
 * l'ID è fisso perché app e server si aggiornano ciascuno per conto proprio.
 */
export const LEGACY_SPACE_ID = '5bace000-0000-4000-8000-000000000001'

/** Spese previste, uguali sul dispositivo e sul server. Fa parte di una migrazione già applicata: non va modificata. */
export const plannedTable = `CREATE TABLE planned_expenses (
  id TEXT PRIMARY KEY NOT NULL,
  space_id TEXT NOT NULL REFERENCES spaces(id) DEFERRABLE INITIALLY DEFERRED,
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  amount_cents INTEGER NOT NULL CHECK (typeof(amount_cents) = 'integer' AND amount_cents >= 0),
  category_id TEXT NOT NULL REFERENCES categories(id) DEFERRABLE INITIALLY DEFERRED,
  due_date TEXT NOT NULL CHECK (due_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  due_day INTEGER NOT NULL CHECK (due_day BETWEEN 1 AND 31),
  repeat_months INTEGER NOT NULL CHECK (repeat_months >= 0),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
)`

/** Aggiunge il giorno da cui si mette da parte. Fa parte di una migrazione già applicata: non va modificata. */
export const plannedSavingColumn = [
  'ALTER TABLE planned_expenses ADD COLUMN saving_from TEXT',
  'UPDATE planned_expenses SET saving_from = date(created_at / 1000, \'unixepoch\')'
]
