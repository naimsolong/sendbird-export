CREATE TABLE IF NOT EXISTS comparison_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  channel_url TEXT NOT NULL,
  channel_name TEXT,

  -- Message context (the message being queried)
  message_id TEXT NOT NULL,
  user_message TEXT NOT NULL,
  sender_id TEXT,
  sender_nickname TEXT,
  message_timestamp TEXT,

  -- Previous AI response (from actual Sendbird conversation - bot response at that time)
  bot_message_id TEXT,
  bot_response TEXT,
  bot_timestamp TEXT,

  -- New AI response (from local ADK query)
  new_response TEXT,
  new_response_app_type TEXT CHECK(new_response_app_type IN ('customer', 'carer')),
  new_response_timestamp TEXT,

  -- Metadata
  zip_name TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  notes TEXT
);

CREATE INDEX IF NOT EXISTS idx_channel_url ON comparison_reports(channel_url);
CREATE INDEX IF NOT EXISTS idx_zip_name ON comparison_reports(zip_name);
CREATE INDEX IF NOT EXISTS idx_created_at ON comparison_reports(created_at);
