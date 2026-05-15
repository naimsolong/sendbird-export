import Database from 'better-sqlite3'
import { resolve, dirname } from 'path'
import { mkdirSync, existsSync } from 'fs'

let db: Database.Database | null = null

export function getDatabase(): Database.Database {
  if (!db) {
    const dbPath = resolve(process.cwd(), 'data', 'sendbird-export.db')
    const dbDir = dirname(dbPath)

    // Ensure data directory exists
    if (!existsSync(dbDir)) {
      mkdirSync(dbDir, { recursive: true })
    }

    db = new Database(dbPath)
    db.pragma('journal_mode = WAL')

    // Initialize schema and run migrations
    initSchema(db)
    runMigrations(db)
  }
  return db
}

function runMigrations(database: Database.Database) {
  // Migration: Add UNIQUE constraint on channel_url if not exists
  // We create a unique index if it doesn't exist
  try {
    database.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_channel_url_unique ON comparison_reports(channel_url)")
  } catch (error) {
    // Index might already exist or there are duplicates - ignore
  }
}

function initSchema(database: Database.Database) {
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

export interface ComparisonReport {
  id?: number
  channel_url: string
  channel_name?: string
  message_id: string
  user_message: string
  sender_id?: string
  sender_nickname?: string
  message_timestamp?: string
  bot_message_id?: string
  bot_response?: string
  bot_timestamp?: string
  new_response: string
  new_response_app_type: 'customer' | 'carer'
  new_response_timestamp?: string
  zip_name?: string
  created_at?: string
  notes?: string
}

export interface ReportFilters {
  channelUrl?: string
  zipName?: string
  appType?: 'customer' | 'carer'
  startDate?: string
  endDate?: string
}

export function saveComparisonReport(report: ComparisonReport): number {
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
    report.channel_name,
    report.message_id,
    report.user_message,
    report.sender_id,
    report.sender_nickname,
    report.message_timestamp,
    report.bot_message_id,
    report.bot_response,
    report.bot_timestamp,
    report.new_response,
    report.new_response_app_type,
    report.new_response_timestamp || new Date().toISOString(),
    report.zip_name,
    report.notes
  )

  return result.lastInsertRowid as number
}

export function getComparisonReports(filters?: ReportFilters): ComparisonReport[] {
  const db = getDatabase()
  let query = 'SELECT * FROM comparison_reports WHERE 1=1'
  const params: (string | undefined)[] = []

  if (filters?.channelUrl) {
    query += ' AND channel_url = ?'
    params.push(filters.channelUrl)
  }
  if (filters?.zipName) {
    query += ' AND zip_name = ?'
    params.push(filters.zipName)
  }
  if (filters?.appType) {
    query += ' AND new_response_app_type = ?'
    params.push(filters.appType)
  }
  if (filters?.startDate) {
    query += ' AND created_at >= ?'
    params.push(filters.startDate)
  }
  if (filters?.endDate) {
    query += ' AND created_at <= ?'
    params.push(filters.endDate)
  }

  query += ' ORDER BY created_at DESC'

  const stmt = db.prepare(query)
  return stmt.all(...params) as ComparisonReport[]
}

export function getComparisonReportById(id: number): ComparisonReport | null {
  const db = getDatabase()
  const stmt = db.prepare('SELECT * FROM comparison_reports WHERE id = ?')
  return stmt.get(id) as ComparisonReport | null
}

export function deleteComparisonReport(id: number): boolean {
  const db = getDatabase()
  const stmt = db.prepare('DELETE FROM comparison_reports WHERE id = ?')
  const result = stmt.run(id)
  return result.changes > 0
}

export function updateComparisonReport(id: number, updates: Partial<ComparisonReport>): boolean {
  const db = getDatabase()
  const fields: string[] = []
  const values: (string | number | undefined)[] = []

  const allowedFields = [
    'channel_url', 'channel_name', 'message_id', 'user_message',
    'sender_id', 'sender_nickname', 'message_timestamp',
    'bot_message_id', 'bot_response', 'bot_timestamp',
    'new_response', 'new_response_app_type', 'new_response_timestamp',
    'zip_name', 'notes'
  ]

  for (const [key, value] of Object.entries(updates)) {
    if (allowedFields.includes(key) && key !== 'id') {
      fields.push(`${key} = ?`)
      values.push(value)
    }
  }

  if (fields.length === 0) return false

  values.push(id)
  const stmt = db.prepare(`UPDATE comparison_reports SET ${fields.join(', ')} WHERE id = ?`)
  const result = stmt.run(...values)
  return result.changes > 0
}
