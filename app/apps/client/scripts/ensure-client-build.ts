/**
 * Makes a build the e2e specs serve, only when its sources changed since the
 * last one (test-run/ensureBuild.ts): the client in dist/, or the one named.
 *
 *   bun scripts/ensure-client-build.ts [client|public|phone|landing|landing-no-releases]
 */
import { E2E_BUILDS, type E2eBuildName } from './test-run/e2eBuilds'
import { ensureBuild } from './test-run/ensureBuild'

const name = process.argv[2] ?? 'client'
if (!(name in E2E_BUILDS)) throw new Error(`no such build: ${name}`)
ensureBuild(name as E2eBuildName)
