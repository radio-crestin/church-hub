import { readdirSync } from 'node:fs'

import { E2E_PREFIX, REPO_ROOT } from './repoPaths'

/** Every e2e spec file, repo-relative (`app/apps/client/e2e/bible.spec.ts`). */
export function listSpecFiles(): string[] {
  return readdirSync(`${REPO_ROOT}${E2E_PREFIX}`)
    .filter((name) => name.endsWith('.spec.ts'))
    .sort()
    .map((name) => `${E2E_PREFIX}${name}`)
}
