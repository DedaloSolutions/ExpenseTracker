-- Database del server prima degli spazi, con un dispositivo collegato e una spesa
CREATE TABLE categories (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL CHECK (length(trim(name)) > 0),
    color TEXT NOT NULL,
    icon TEXT NOT NULL,
    position INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER
  );
CREATE TABLE places (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    latitude REAL NOT NULL CHECK (latitude BETWEEN -90 AND 90),
    longitude REAL NOT NULL CHECK (longitude BETWEEN -180 AND 180),
    radius_meters INTEGER NOT NULL CHECK (radius_meters > 0),
    ignored INTEGER NOT NULL DEFAULT 0 CHECK (ignored IN (0, 1)),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER
  );
CREATE TABLE expenses (
    id TEXT PRIMARY KEY NOT NULL,
    date TEXT NOT NULL CHECK (date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    amount_cents INTEGER NOT NULL CHECK (typeof(amount_cents) = 'integer' AND amount_cents >= 0),
    note TEXT NOT NULL DEFAULT '',
    category_id TEXT NOT NULL REFERENCES categories(id) DEFERRABLE INITIALLY DEFERRED,
    place_id TEXT REFERENCES places(id) DEFERRABLE INITIALLY DEFERRED,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER
  );
ALTER TABLE categories ADD COLUMN seq INTEGER NOT NULL DEFAULT 0;
CREATE INDEX categories_seq ON categories(seq);
ALTER TABLE expenses ADD COLUMN seq INTEGER NOT NULL DEFAULT 0;
CREATE INDEX expenses_seq ON expenses(seq);
CREATE TABLE devices (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER
);
CREATE TABLE pairing_codes (code_hash TEXT PRIMARY KEY NOT NULL, expires_at INTEGER NOT NULL);
INSERT INTO categories VALUES ('00000000-0000-4000-8000-000000000001', 'Spesa', 'teal', 'tag', 0, 1, 1, NULL, 1);
INSERT INTO expenses VALUES ('00000000-0000-4000-8000-000000000002', '2025-03-04', 100, '', '00000000-0000-4000-8000-000000000001', NULL, 1, 1, NULL, 2);
INSERT INTO devices VALUES ('00000000-0000-4000-8000-000000000003', 'Telefono', 'hash', 1, NULL);
PRAGMA user_version = 1;
