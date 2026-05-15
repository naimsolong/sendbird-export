/**
 * Database Service for CLI
 * Standalone version that doesn't depend on Nuxt
 */

import Database from 'better-sqlite3'
import { resolve, dirname } from 'path'
import { mkdirSync, existsSync } from 'fs'

let db = null

export function getDatabase() {
  if (!db) {
    const dbPath = resolve(process.cwd(), 'data', 'sendbird-export.db')
    const dbDir = dirname(dbPath)

    if (!existsSync(dbDir)) {
      mkdirSync(dbDir, { recursive: true })
    }

    db = new Database(dbPath)
    db.pragma('journal_mode = WAL')

    // Initialize schema
    initSchema(db)

    // Run migrations
    runMigrations(db)
  }
  return db
}

function initSchema(database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS comparison_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      channel_url TEXT NOT NULL UNIQUE,
      channel_name TEXT,
      message_id TEXT NOT NULL,
      user_message TEXT NOT NULL,
      sender_id TEXT,
      sender_nickname TEXT,
      message_timestamp TEXT,
      bot_message_id TEXT,
      bot_response TEXT,
      bot_timestamp TEXT,
      new_response TEXT,
      new_response_app_type TEXT CHECK(new_response_app_type IN ('customer', 'carer')),
      new_response_timestamp TEXT,
      zip_name TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      notes TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_channel_url ON comparison_reports(channel_url);
    CREATE INDEX IF NOT EXISTS idx_zip_name ON comparison_reports(zip_name);
    CREATE INDEX IF NOT EXISTS idx_created_at ON comparison_reports(created_at);
  `)
}

function runMigrations(database) {
  // Migration: Add UNIQUE constraint on channel_url if not exists
  try {
    database.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_channel_url_unique ON comparison_reports(channel_url)")
  } catch (error) {
    // Index might already exist or there are duplicates - ignore
  }
}

export function saveComparisonReport(report) {
  const db = getDatabase()
  const stmt = db.prepare(`
    INSERT INTO comparison_reports (
      channel_url, channel_name,
      message_id, user_message, sender_id, sender_nickname, message_timestamp,
      bot_message_id, bot_response, bot_timestamp,
      new_response, new_response_app_type, new_response_timestamp,
      zip_name, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(channel_url) DO UPDATE SET
      channel_name = excluded.channel_name,
      message_id = excluded.message_id,
      user_message = excluded.user_message,
      sender_id = excluded.sender_id,
      sender_nickname = excluded.sender_nickname,
      message_timestamp = excluded.message_timestamp,
      bot_message_id = excluded.bot_message_id,
      bot_response = excluded.bot_response,
      bot_timestamp = excluded.bot_timestamp,
      new_response = excluded.new_response,
      new_response_app_type = excluded.new_response_app_type,
      new_response_timestamp = excluded.new_response_timestamp,
      zip_name = excluded.zip_name,
      notes = excluded.notes
  `)

  const result = stmt.run(
    report.channel_url,
    report.channel_name || null,
    report.message_id,
    report.user_message,
    report.sender_id || null,
    report.sender_nickname || null,
    report.message_timestamp || null,
    report.bot_message_id || null,
    report.bot_response || null,
    report.bot_timestamp || null,
    report.new_response,
    report.new_response_app_type,
    report.new_response_timestamp || new Date().toISOString(),
    report.zip_name || null,
    report.notes || null
  )

  return result.lastInsertRowid
}