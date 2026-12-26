import { DatabaseSync, type SQLInputValue } from 'node:sqlite'

/** The first row a query finds in the database file, as it is saved now. */
export function readRow<T>(
  path: string,
  sql: string,
  ...values: SQLInputValue[]
): T {
  const db = new DatabaseSync(path, { readOnly: true })
  try {
    return db.prepare(sql).get(...values) as T
  } finally {
    db.close()
  }
}
