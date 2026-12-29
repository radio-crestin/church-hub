import type { Codex } from './openCodex'
import type { HearingSettings } from '../types'

/** Whether Codex can listen here, or what is missing: a sign-in with ChatGPT (an API key is never used), or a version with a model that takes audio in. */
export type CodexEar =
  | { state: 'ready'; model: string }
  | { state: 'notInstalled' | 'signedOut' | 'apiKey' | 'tooOld' }

interface CodexModel {
  model: string
  inputModalities?: string[]
}

/** Reads it from a running Codex; nothing is sent to be heard. The model is the setting's, or the newest one here that takes audio in. */
export async function readCodexEar(
  codex: Codex | null,
  settings: HearingSettings,
): Promise<CodexEar> {
  if (!codex) return { state: 'notInstalled' }
  const { account } = await codex.request<{
    account: { type: string } | null
  }>('account/read')
  if (!account) return { state: 'signedOut' }
  if (account.type !== 'chatgpt') return { state: 'apiKey' }
  const { data } = await codex.request<{ data: CodexModel[] }>('model/list')
  const hearing = data
    .filter((entry) => entry.inputModalities?.includes('audio'))
    .map((entry) => entry.model)
  const model = hearing.includes(settings.model) ? settings.model : hearing[0]
  return model ? { state: 'ready', model } : { state: 'tooOld' }
}
