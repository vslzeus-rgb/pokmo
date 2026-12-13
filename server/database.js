import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';

const databasePath = resolve(process.env.DATABASE_PATH || './data/grovebound.sqlite');
mkdirSync(dirname(databasePath), { recursive: true });

export const database = new Database(databasePath);
database.pragma('journal_mode = WAL');
database.pragma('foreign_keys = ON');
database.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    display_name TEXT NOT NULL,
    email TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS identities (
    provider TEXT NOT NULL,
    subject TEXT NOT NULL,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (provider, subject)
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);

  CREATE TABLE IF NOT EXISTS oauth_transactions (
    flow_hash TEXT PRIMARY KEY,
    provider TEXT NOT NULL,
    state TEXT NOT NULL,
    nonce TEXT NOT NULL,
    code_verifier TEXT NOT NULL,
    expires_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS oauth_transactions_expiry ON oauth_transactions(expires_at);

  CREATE TABLE IF NOT EXISTS game_progress (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    progress_json TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );
`);

export const defaultProgress = Object.freeze({
  nectar: 0,
  bond: 0,
  caught: [],
  tapPower: 1,
  autoRate: 0,
  encounter: 0,
  tapLevel: 0,
  autoLevel: 0,
});

export const knownCreatures = Object.freeze({
  Bulbasaur: { kind: 'grass', icon: '🌱' },
  Charmander: { kind: 'fire', icon: '🔥' },
  Squirtle: { kind: 'water', icon: '💧' },
  Pikachu: { kind: 'electric', icon: '⚡' },
  Eevee: { kind: 'normal', icon: '✦' },
  Oddish: { kind: 'grass', icon: '🍃' },
});

export function getProgress(userId) {
  const row = database.prepare('SELECT progress_json FROM game_progress WHERE user_id = ?').get(userId);
  if (!row) return { ...defaultProgress, caught: [] };
  try {
    const saved = JSON.parse(row.progress_json);
    return { ...defaultProgress, ...saved, caught: Array.isArray(saved.caught) ? saved.caught : [] };
  } catch {
    return { ...defaultProgress, caught: [] };
  }
}

export function saveProgress(userId, progress) {
  database.prepare(`
    INSERT INTO game_progress (user_id, progress_json, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      progress_json = excluded.progress_json,
      updated_at = excluded.updated_at
  `).run(userId, JSON.stringify(progress), Date.now());
}

export function findOrCreateUser(provider, subject, email, displayName) {
  const now = Date.now();
  const transaction = database.transaction(() => {
    let user = database.prepare(`
      SELECT users.id, users.display_name, users.email
      FROM identities JOIN users ON users.id = identities.user_id
      WHERE identities.provider = ? AND identities.subject = ?
    `).get(provider, subject);

    if (user) {
      const updatedName = displayName || user.display_name;
      const updatedEmail = email || user.email;
      database.prepare('UPDATE users SET display_name = ?, email = ?, updated_at = ? WHERE id = ?')
        .run(updatedName, updatedEmail, now, user.id);
      return { id: user.id, displayName: updatedName, email: updatedEmail };
    }

    const id = randomUUID();
    database.prepare('INSERT INTO users (id, display_name, email, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
      .run(id, displayName || 'Field explorer', email, now, now);
    database.prepare('INSERT INTO identities (provider, subject, user_id, created_at) VALUES (?, ?, ?, ?)')
      .run(provider, subject, id, now);
    return { id, displayName: displayName || 'Field explorer', email };
  });
  return transaction();
}