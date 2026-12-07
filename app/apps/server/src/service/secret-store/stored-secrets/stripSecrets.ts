import { recordResetFeatures } from './resetFeatures'
import type { SecretFeature } from './secretColumns'
import { secretEntries } from './secretEntries'
import type { Database } from 'bun:sqlite'

/**
 * Takes every secret out of a copy of the database that leaves this
 * computer (cloud and Google Drive backups), sealed or not: sign-ins are
 * removed, keys and passwords emptied, tokens marked for renewal at restore
 * (stripTokens). The features they belong to are recorded in the copy, so
 * after a restore the Backup page lists what to set up again.
 */
export function stripSecrets(db: Database): Set<SecretFeature> {
  const stripped = new Set<SecretFeature>()
  for (const entry of [...secretEntries(db)]) {
    entry.strip()
    if (entry.feature) stripped.add(entry.feature)
  }
  if (stripped.size > 0) recordResetFeatures(db, stripped)
  return stripped
}
