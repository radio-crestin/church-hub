import { carry, SECTION_FIELD } from './carry'
import { channelNow, type Draft } from './draft'
import type { ChannelPlan } from '../types'

/**
 * A moved input takes its strip's mix along: every bus and FX send, fader,
 * mute, LR, pan, groups and polarity. The plan's own values are written over
 * them; its processing went along in planProcessing.
 */
export function carryMoved(draft: Draft, c: ChannelPlan): void {
  if (c.fromChannel === c.channel) return
  const strip = channelNow(draft, c.fromChannel)
  if (!strip) return
  carry(
    c,
    strip,
    (field) =>
      /^(mix|grp)\//.test(field) ||
      (/^preamp\//.test(field) && !SECTION_FIELD.hpf.test(field)),
  )
}
