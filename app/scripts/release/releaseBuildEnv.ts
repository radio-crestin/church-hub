/**
 * The environment CI builds a release in (build-desktop.yml), so a local
 * build talks to the same backend as the Windows and Linux ones: the
 * BACKEND_PUBLIC_URL repo variable baked into the sidecar, read from GitHub
 * at build time and never written down here; CHURCH_HUB_BUILD_BACKEND_URL in
 * the environment stands in for it where gh cannot read repo variables (a
 * token without admin rights answers 403). Port overrides a worktree may
 * set are dropped: the release client talks to the app's own port. CI is
 * set, so every step fails as it would there instead of only warning.
 */
import { execFileSync } from 'node:child_process'

export const RELEASE_REPO = 'radio-crestin/church-hub'

export function releaseBuildEnv(): NodeJS.ProcessEnv {
  const { VITE_API_PORT, VITE_SERVER_PORT, VITE_API_HOST, ...env } = process.env
  const backend =
    env.CHURCH_HUB_BUILD_BACKEND_URL ||
    execFileSync(
      'gh',
      ['variable', 'get', 'BACKEND_PUBLIC_URL', '--repo', RELEASE_REPO],
      { stdio: ['ignore', 'pipe', 'pipe'], timeout: 30_000 },
    )
      .toString()
      .trim()
  return { ...env, CI: 'true', CHURCH_HUB_BUILD_BACKEND_URL: backend }
}
