import { type DiffEntry, diffField } from './diffField'
import { channelStrip } from './planner/stripPaths'
import type { ConsolePlan, DiffGroup } from './types'

const word = (v: string | number | null) =>
  String(v ?? '')
    .replace(/"/g, '')
    .toUpperCase()

function isOff(v: string | number | null): boolean {
  if (v === null) return false
  if (String(v) === '-oo') return true
  const n = Number(v)
  return Number.isFinite(n) && n <= -90
}

/** Why one changed field needs the user's eye: a mute, an LR assignment, a send or fader to -oo, output dynamics, routing. */
export function entryRisk(e: DiffEntry, strip: string): string | undefined {
  const name = diffField(e, strip)
  if (name === 'mix/on') return word(e.newValue) === 'OFF' ? 'muted' : 'unmuted'
  if (/^mix\/(st|mono|lr)$/.test(name))
    return word(e.newValue) === 'OFF' ? 'off LR' : 'to LR'
  if (/^mix\/\d+\/grpon$/.test(name)) return 'bus assignment'
  if (/^mix\/\d+\/level$/.test(name) && isOff(e.newValue) && !isOff(e.oldValue))
    return 'send to -oo'
  if (name === 'mix/fader' && isOff(e.newValue) && !isOff(e.oldValue))
    return 'fader to -oo'
  if (e.category === 'dynamics' && /^(bus|main|mtx|lr)\b/.test(e.strip))
    return 'output dynamics'
  if (
    e.category === 'routing' ||
    e.strip === 'outputs' ||
    e.strip === 'routing'
  )
    return 'routing'
  return undefined
}

/**
 * Why a changed strip needs the user's eye before it is applied (the "!"
 * lines of the summary): a channel outside the planned inputs, and each
 * risky field (mute, LR, bus assignment, a send or fader to -oo, output
 * dynamics, routing). Empty when nothing on it is risky.
 */
export function stripRisks(group: DiffGroup, plan: ConsolePlan): string[] {
  const isChannel = group.strip.startsWith('ch/')
  const outside =
    isChannel &&
    !plan.channels.some((c) => channelStrip(c.channel) === group.strip)
      ? [
          plan.freedChannels.some((n) => channelStrip(n) === group.strip)
            ? 'outside the inputs: freed'
            : 'outside the inputs',
        ]
      : []
  const fields = group.categories
    .flatMap((c) => c.entries)
    .map((e) => entryRisk(e, group.strip))
    .filter((r): r is string => Boolean(r))
  return [...new Set([...outside, ...fields])]
}
