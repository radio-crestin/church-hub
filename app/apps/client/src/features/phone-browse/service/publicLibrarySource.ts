import type { PublicSource } from '~/features/public-app/service/churchPage'
import { HUB_URL } from '../../../../../server/src/service/backend/hubUrl'

/**
 * Church Hub's public library: the songs an admin picks, whitelists and
 * uploads by hand to the hub's public bucket, served under /cdn with CORS
 * `*` (docs/mobile-apps.md). The phone app browses it and its demo plays
 * it; the app ships no lyrics.
 */
export const PUBLIC_LIBRARY: PublicSource = {
  sourceId: 'church-hub-public',
  name: 'Church Hub',
  manifestUrl: `${HUB_URL}/cdn/libraries/church-hub-public/manifest.json`,
}
