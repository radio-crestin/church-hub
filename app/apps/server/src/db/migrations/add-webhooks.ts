import type { Database } from 'bun:sqlite'

/**
 * Tables for webhooks. Idempotent.
 * - webhooks: where each one POSTs, its secret (sealed; it signs the body)
 *   and the live event names it receives, as a JSON array.
 * - webhook_deliveries: each delivery's final outcome, the last 20 per
 *   webhook (recordDelivery prunes), gone with their webhook.
 */
export function addWebhooks(db: Database): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS webhooks (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      url TEXT NOT NULL,
      secret TEXT NOT NULL DEFAULT '',
      events TEXT NOT NULL DEFAULT '[]',
      is_enabled INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL DEFAULT (unixepoch()),
      updated_at INTEGER NOT NULL DEFAULT (unixepoch())
    )
  `)
  db.run(`
    CREATE TABLE IF NOT EXISTS webhook_deliveries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      webhook_id TEXT NOT NULL REFERENCES webhooks(id) ON DELETE CASCADE,
      event_id TEXT NOT NULL,
      event TEXT NOT NULL,
      status_code INTEGER,
      ok INTEGER NOT NULL,
      error TEXT,
      attempts INTEGER NOT NULL,
      duration_ms INTEGER NOT NULL,
      delivered_at INTEGER NOT NULL DEFAULT (unixepoch())
    )
  `)
  db.run(
    'CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_webhook ON webhook_deliveries(webhook_id, id)',
  )
}
