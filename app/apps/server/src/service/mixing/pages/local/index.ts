/**
 * Pages a program on this computer serves on 127.0.0.1 (an agent's script:
 * page_live_start with port and pid), which every device opens through
 * Church Hub (routes/mixing-page-local.ts).
 */
export { LOCAL_PAGE_PREFIX, localPagePath } from './localPagePath'
export { proxyLocalPage } from './proxyLocalPage'
export { startLocalPage } from './startLocalPage'
