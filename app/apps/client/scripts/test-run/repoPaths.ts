import { fileURLToPath } from 'node:url'

/** The repository's root, the client package and its e2e folder (absolute, POSIX separators). */
const toPosix = (url: URL) => fileURLToPath(url).split('\\').join('/')

export const REPO_ROOT = toPosix(new URL('../../../../../', import.meta.url))
export const CLIENT_DIR = toPosix(new URL('../../', import.meta.url))
export const E2E_DIR = `${CLIENT_DIR}e2e/`

/** The e2e folder as a repo-relative prefix: `app/apps/client/e2e/`. */
export const E2E_PREFIX = E2E_DIR.slice(REPO_ROOT.length)
