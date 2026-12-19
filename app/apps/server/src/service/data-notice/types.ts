/**
 * What happened to this computer's data at startup that an administrator
 * should hear about, shown once in the app until dismissed. `downgrade`:
 * an older Church Hub opened data a newer one had saved; `keptIn` is the
 * copy of that data next to app.db, or null when it couldn't be made.
 */
export interface DataNotice {
  kind: 'downgrade'
  at: string
  fromVersion: string
  toVersion: string
  keptIn: string | null
}
