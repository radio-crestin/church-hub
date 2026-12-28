import { findAiMixingSetup } from './files/findAiMixingSetup'
import type { AiMixingSetup } from './types'
import { mixingLogger } from '../../logger'
import { serviceLiveNow } from '../../measure/live/serviceLiveNow'
import { type PlanText, text } from '../../planText/planText'
import { getActiveConsole } from '../../tools/getActiveConsole'
import { isConsoleConnected } from '../follow/isConsoleConnected'
import { readBroadcast } from '../store/readBroadcast'

export type CopyCheck =
  | { why: PlanText }
  | { why: null; setup: AiMixingSetup; consoleId: string }

/** Whether AI Mixing's setup can come into virtual mixer `mixerId` now: the setup and the console it is for, or why it can't. */
export function whyNotCopy(mixerId: string): CopyCheck {
  let setup: AiMixingSetup | null
  try {
    setup = findAiMixingSetup()
  } catch (error) {
    mixingLogger.warn("AI Mixing's setup could not be read", {
      error: String(error),
    })
    return { why: text('aiMixing.cannot.unreadable') }
  }
  if (!setup) return { why: text('aiMixing.cannot.notFound') }
  if (setup.mix.channels.length === 0) {
    return { why: text('aiMixing.cannot.noChannels') }
  }
  // The sound card settings are kept per console, and the practice mixer has a card of its own.
  const { console: active } = getActiveConsole()
  if (!active) return { why: text('aiMixing.cannot.noConsole') }
  if (active.kind === 'practice') {
    return { why: text('aiMixing.cannot.practice') }
  }
  if (!isConsoleConnected()) {
    return { why: text('aiMixing.cannot.notConnected') }
  }
  // Nothing takes the place of a setup that a service or OBS may be playing.
  if (serviceLiveNow()) return { why: text('aiMixing.cannot.live') }
  if (readBroadcast(mixerId).config.output.target !== 'none') {
    return { why: text('aiMixing.cannot.inUse') }
  }
  return { why: null, setup, consoleId: active.id }
}
