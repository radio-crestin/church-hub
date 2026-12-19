import { type StripSection, stripSectionOf } from './stripSections'
import type { TrackedResult } from '../../changes/types'
import { MixingInputError } from '../../console/mixingErrors'
import { readTargetParams } from '../../console/readTargetParams'
import type { MixTarget, MixValue, StripTarget } from '../../types'
import type { ToolWriter } from '../types'
import { writeChanges } from '../writeFields'

const sameStrip = (a: MixTarget, b: StripTarget) =>
  a.kind === b.kind &&
  (a.kind === 'main' ||
    ('number' in a && 'number' in b && a.number === b.number))

/**
 * X AIR Edit's Copy and Paste: a strip's settings in the chosen sections,
 * read from one strip and written to another of the same kind as one change
 * (one Undo). A channel's sends go with its Sends section; the preamp's
 * gain stays with its input socket.
 */
export async function copyStripSettings(
  from: StripTarget,
  to: StripTarget,
  sections: readonly StripSection[],
  writer: ToolWriter,
): Promise<TrackedResult> {
  if (from.kind !== to.kind) {
    throw new MixingInputError(
      `Paste ${from.kind} settings onto a ${from.kind}`,
    )
  }
  if (sameStrip(from, to)) {
    throw new MixingInputError('Paste onto another strip than the copied one')
  }
  const chosen = new Set(sections)
  const changes: MixValue[] = []
  for (const info of await readTargetParams(from)) {
    if (info.readonly || info.value === null) continue
    if (!chosen.has(stripSectionOf(info.param))) continue
    if (sameStrip(info.target, from)) {
      changes.push({ target: to, param: info.param, value: info.value })
    } else if (info.target.kind === 'send' && to.kind === 'channel') {
      if (!chosen.has('sends')) continue
      changes.push({
        target: { ...info.target, channel: to.number },
        param: info.param,
        value: info.value,
      })
    }
  }
  return writeChanges(changes, writer)
}
