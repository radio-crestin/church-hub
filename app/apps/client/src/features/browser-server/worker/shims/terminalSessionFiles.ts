import type { SessionFile } from '../../../../../../server/src/service/mixing/terminals/types'

/**
 * `service/mixing/terminals/launch/sessionFiles.ts` in the browser build:
 * terminals run on the church PC only (`/api/mixing` is PC-only,
 * pcOnlyRoutes.ts), so a session folder's know-how texts stay out of the
 * web app.
 */
export function sessionFiles(_mcpUrl: string): SessionFile[] {
  return []
}
