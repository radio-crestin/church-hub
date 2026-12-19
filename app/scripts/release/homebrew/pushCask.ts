import { execFileSync } from 'node:child_process'

export const TAP_REPO = 'radio-crestin/homebrew-tap'
const CASK_PATH = 'Casks/church-hub.rb'

function ghApi(args: string[], input?: string): string {
  return execFileSync('gh', ['api', ...args], {
    input,
    stdio: ['pipe', 'pipe', 'pipe'],
    timeout: 60_000,
  }).toString()
}

/** The cask as the tap holds it now, with the blob sha GitHub wants to replace it. */
function currentCask(): { sha: string; text: string } | null {
  try {
    const file = JSON.parse(
      ghApi([`repos/${TAP_REPO}/contents/${CASK_PATH}`]),
    ) as { sha: string; content: string }
    return {
      sha: file.sha,
      text: Buffer.from(file.content, 'base64').toString('utf8'),
    }
  } catch (error) {
    const stderr = String((error as { stderr?: Buffer }).stderr ?? '')
    if (stderr.includes('HTTP 404')) return null
    throw error
  }
}

/**
 * Commits the cask to the tap's default branch with the gh login running
 * the release, which needs push access to the tap. Returns false when the
 * tap already has exactly this cask.
 */
export function pushCask(cask: string, version: string): boolean {
  const current = currentCask()
  if (current?.text === cask) return false
  ghApi(
    [
      '--method',
      'PUT',
      `repos/${TAP_REPO}/contents/${CASK_PATH}`,
      '--input',
      '-',
    ],
    JSON.stringify({
      message: `church-hub ${version}`,
      content: Buffer.from(cask).toString('base64'),
      ...(current && { sha: current.sha }),
    }),
  )
  return true
}
