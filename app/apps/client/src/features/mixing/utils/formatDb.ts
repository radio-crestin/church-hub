import { MIN_DB } from '../constants'

/** A level as the console shows it: "-∞", "0.0", "+3.5", "-12.0". */
export function formatDb(db: number): string {
  if (db <= MIN_DB) return '-∞'
  const text = db.toFixed(1)
  return db > 0 ? `+${text}` : text === '-0.0' ? '0.0' : text
}
