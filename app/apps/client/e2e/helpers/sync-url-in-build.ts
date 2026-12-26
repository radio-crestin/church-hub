/**
 * The sync service's address in the shared public build (e2eBuilds.ts). Each
 * worker has a sync service of its own, so public-app.ts puts that one's
 * address in its place as it serves the build. Nothing listens here.
 */
export const SYNC_URL_IN_BUILD = 'http://127.0.0.1:65001'
