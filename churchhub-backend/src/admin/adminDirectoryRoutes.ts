import { Hono } from 'hono'
import { listStorageRequests } from '../churchVideos/listStorageRequests'
import { readBackupSettings } from '../backup/backupSettings'
import { createBackupBucket } from '../backup/storage/createBackupBucket'
import { listSubmissions } from '../library/listSubmissions'
import { readFeatured } from '../library/readFeatured'
import { listChurchDirectory } from '../sync/members/listChurchDirectory'
import { listSharedLibraries } from '../sync/members/listSharedLibraries'
import { createSyncStore } from '../sync/state/createSyncStore'
import { SyncError } from '../sync/SyncError'
import type { AdminContext, AdminEnv } from './AdminEnv'
import { readAudit } from './auditLog'
import { listAdminAccounts } from './listAdminAccounts'

/** A page's cursor: a church or library id, as the last page returned it. */
const CURSOR = /^[A-Za-z0-9_-]{1,128}$/
const MAX_QUERY_LENGTH = 100
const RECENT_AUDIT_ENTRIES = 10

function readCursor(c: AdminContext): string | null {
  const cursor = c.req.query('cursor') || null
  if (cursor !== null && !CURSOR.test(cursor)) {
    throw new SyncError(400, 'invalid_request', 'Invalid cursor')
  }
  return cursor
}

/**
 * What the admin panel reads to show the service (mounted under
 * /admin/api/directory, behind its sign-in and audit): every church and
 * shared library, a page at a time, and the overview's counts. Read only.
 */
const adminDirectory = new Hono<AdminEnv>()

/** GET …/churches?query&cursor: every church, a page at a time, searchable. */
adminDirectory.get('/churches', async (c) => {
  const query = (c.req.query('query') ?? '').slice(0, MAX_QUERY_LENGTH)
  return c.json(
    await listChurchDirectory(createSyncStore(c.env), {
      cursor: readCursor(c),
      query,
    })
  )
})

/** GET …/libraries?cursor: every published shared library, a page at a time. */
adminDirectory.get('/libraries', async (c) =>
  c.json(await listSharedLibraries(createSyncStore(c.env), readCursor(c)))
)

/** GET …/storage-requests: the churches waiting for storage for their videos, oldest first. */
adminDirectory.get('/storage-requests', async (c) =>
  c.json({ requests: await listStorageRequests(createSyncStore(c.env)) })
)

/**
 * GET …/overview: cheap counts for the panel's first screen (the first
 * page of churches, the accounts' total, the queue, the featured sources)
 * and the newest audit entries.
 */
adminDirectory.get('/overview', async (c) => {
  const store = createSyncStore(c.env)
  const settings = readBackupSettings(c.env)
  const backups = createBackupBucket(settings.bucket)
  const [churches, accounts, submissions, featured, storageRequests, recentAudit] = await Promise.all([
    listChurchDirectory(store, { cursor: null, query: '' }),
    listAdminAccounts(backups, settings, '', 1),
    listSubmissions(store.states),
    readFeatured(store.bucket),
    listStorageRequests(store),
    readAudit(backups, RECENT_AUDIT_ENTRIES),
  ])
  return c.json({
    churches: { count: churches.churches.length, more: churches.nextCursor !== null },
    accounts: accounts.total,
    submissionsWaiting: submissions.length,
    featuredSources: featured.length,
    storageRequests: storageRequests.length,
    recentAudit,
  })
})

export default adminDirectory
