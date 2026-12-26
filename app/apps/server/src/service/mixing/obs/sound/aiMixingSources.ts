import type { ObsRequester } from '../obsRequester'

/** AI Mixing's OBS plug-in: its source's kind, and the source it falls back to unless told otherwise. */
const KIND = 'ai_mixing_broadcast'
const DEFAULT_BACKUP = 'mixer_asio'

export interface AiMixingSource {
  name: string
  /** OBS's own source it plays when AI Mixing stops, if it is in OBS; null: none. */
  backup: string | null
}

/** AI Mixing's sources in OBS, each with its backup. */
export async function aiMixingSources(
  obs: ObsRequester,
): Promise<AiMixingSource[]> {
  const { inputs } = await obs.request<{
    inputs: { inputName: string; inputKind?: string }[]
  }>('GetInputList')
  const names = new Set(inputs.map((input) => input.inputName))
  return Promise.all(
    inputs
      .filter((input) => input.inputKind === KIND)
      .map(async ({ inputName }) => {
        const { inputSettings } = await obs.request<{
          inputSettings: { backup?: string; failover?: boolean }
        }>('GetInputSettings', { inputName })
        // OBS leaves out what is at its default.
        const backup = inputSettings.backup ?? DEFAULT_BACKUP
        const used = inputSettings.failover !== false && names.has(backup)
        return { name: inputName, backup: used ? backup : null }
      }),
  )
}
