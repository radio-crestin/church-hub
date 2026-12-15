/**
 * Requests whose answer legitimately waits on long work the user is
 * waiting for (a backup, a restore, a database import or export, a cloud
 * sync, a big import or download, revoking devices: the sync service
 * rewrites the whole library under a new path): Bun closes a connection
 * that sends nothing for its `idleTimeout` (10 s), so these get no idle
 * limit. Cut off, a revoke failed twice over: the browser sends a DELETE
 * again when its connection closes unanswered, and the second one found
 * the device already revoked. Work that can finish on its own (publishing
 * a share or a category) runs in the background instead and answers at
 * once (createJobRunner).
 */
const LONG_RUNNING: Array<[method: string, path: RegExp]> = [
  ['POST', /^\/api\/sync\/now$/],
  ['POST', /^\/api\/sync\/cloud$/],
  ['DELETE', /^\/api\/sync\/cloud$/],
  ['DELETE', /^\/api\/sync\/cloud\/devices\/[A-Za-z0-9_-]{1,64}$/],
  ['POST', /^\/api\/sync\/cloud\/owner\/reset$/],
  ['POST', /^\/api\/backup\/(now|restore|inspect|local\/now|local\/restore)$/],
  ['POST', /^\/api\/backup\/cloud\/backups$/],
  ['POST', /^\/api\/backup\/cloud\/backups\/[A-Za-z0-9_-]+\/restore$/],
  [
    'POST',
    /^\/api\/database\/(export|import|factory-reset|rebuild-search-indexes)$/,
  ],
  ['POST', /^\/api\/songs\/batch$/],
  ['GET', /^\/api\/songs\/export$/],
  ['GET', /^\/api\/song-sources\/export$/],
  ['GET', /^\/api\/song-sources\/[\w-]+\/archive$/],
  ['DELETE', /^\/api\/song-sources\/(shares|publications)\/\d+$/],
]

export function isLongRunningRequest(req: Request): boolean {
  const { pathname } = new URL(req.url)
  return LONG_RUNNING.some(
    ([method, path]) => req.method === method && path.test(pathname),
  )
}
