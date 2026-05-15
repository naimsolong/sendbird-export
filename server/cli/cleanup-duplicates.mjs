import Database from 'better-sqlite3'
import { resolve, dirname } from 'path'
import { mkdirSync, existsSync } from 'fs'

const dbPath = resolve(process.cwd(), 'data', 'sendbird-export.db')
const dbDir = dirname(dbPath)

if (!existsSync(dbDir)) {
  mkdirSync(dbDir, { recursive: true })
}

const db = new Database(dbPath)
db.pragma('journal_mode = WAL')

console.log('=== Cleanup Duplicate Comparison Reports ===\n')

db.exec(`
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
  )
`)

function cleanupDuplicateReports() {
  console.log(`Connected to database: ${dbPath}\n`)

  const nullResult = db.prepare('DELETE FROM comparison_reports WHERE channel_url IS NULL OR LENGTH(channel_url) = 0').run()
  console.log(`Deleted ${nullResult.changes} entries with null/empty channel_url`)

  const nullMsgResult = db.prepare('DELETE FROM comparison_reports WHERE user_message IS NULL OR LENGTH(user_message) = 0').run()
  console.log(`Deleted ${nullMsgResult.changes} entries with null/empty user_message`)

  const nullRespResult = db.prepare('DELETE FROM comparison_reports WHERE new_response IS NULL OR LENGTH(new_response) = 0').run()
  console.log(`Deleted ${nullRespResult.changes} entries with null/empty new_response`)

  const duplicates = db.prepare(`
    SELECT channel_url, MIN(id) as keep_id
    FROM comparison_reports
    GROUP BY channel_url
    HAVING COUNT(*) > 1
  `).all()

  console.log(`\nFound ${duplicates.length} channel_urls with duplicate entries`)

  if (duplicates.length > 0) {
    let totalDeleted = 0
    for (const dup of duplicates) {
      const result = db.prepare('DELETE FROM comparison_reports WHERE channel_url = ? AND id != ?').run(dup.channel_url, dup.keep_id)
      totalDeleted += result.changes
      console.log(`  ${dup.channel_url}: kept id ${dup.keep_id}, deleted ${result.changes} duplicate(s)`)
    }
    console.log(`\nTotal duplicates deleted: ${totalDeleted}`)
  }

  const remaining = db.prepare('SELECT COUNT(*) as count FROM comparison_reports').get()
  console.log(`\nRemaining entries in table: ${remaining.count}`)

  const remainingDups = db.prepare(`
    SELECT channel_url, COUNT(*) as count
    FROM comparison_reports
    GROUP BY channel_url
    HAVING COUNT(*) > 1
  `).all()

  if (remainingDups.length === 0) {
    console.log('No duplicate channel_urls remaining.')
  } else {
    console.log(`WARNING: ${remainingDups.length} duplicate channel_urls still exist!`)
  }
}

cleanupDuplicateReports()

db.close()
console.log('\nDone.')
