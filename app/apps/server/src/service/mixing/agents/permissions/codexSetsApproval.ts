import { mixingLogger } from '../../logger'
import { agentConfigFile } from '../cli/agentConfigFile'
import { readConfigText } from '../cli/readConfigText'

/**
 * Whether the person's own Codex config already says when it asks
 * (`approval_policy`, at its top or in a profile). It then wins over what
 * Codex does in a folder it doesn't trust, and no flag wins over it (Codex
 * 0.180). A config that can't be read counts as one that does.
 */
export function codexSetsApproval(): boolean {
  const text = readConfigText(agentConfigFile('codex'))
  if (!text) return false
  try {
    const config = Bun.TOML.parse(text) as Record<string, unknown>
    const profiles = Object.values(config.profiles ?? {}) as unknown[]
    return [config, ...profiles].some(
      (part) =>
        typeof part === 'object' && part !== null && 'approval_policy' in part,
    )
  } catch (error) {
    mixingLogger.warn("Codex's config could not be read", {
      error: String(error),
    })
    return true
  }
}
