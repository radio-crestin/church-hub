/**
 * Builds the client into dist/ only when its sources changed since the last
 * build (test-run/ensureClientBuild.ts). The e2e servers serve dist/.
 *
 *   bun scripts/ensure-client-build.ts
 */
import { ensureClientBuild } from './test-run/ensureClientBuild'

ensureClientBuild()
