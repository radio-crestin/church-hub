import { CODEX_HEARING_MODEL } from './hearingDefaults'
import { readHearingSettings } from './readHearingSettings'
import type { SessionMode } from '../terminals/conversation/types'
import type { TerminalAgent } from '../terminals/types'

/**
 * The model a new session's Codex runs on: GPT-6.3 Astra, which hears audio, for a Codex conversation while hearing
 * is allowed with Codex hearing itself (Settings › Mixing › Listening and analysis); null keeps Codex's own default. Only a
 * conversation can be given a clip, so a terminal keeps its default.
 */
export function codexHearingModel(
  agent: TerminalAgent,
  mode: SessionMode,
): string | null {
  if (agent !== 'codex' || mode !== 'conversation') return null
  const settings = readHearingSettings()
  return settings.allowed && settings.codex ? CODEX_HEARING_MODEL : null
}
