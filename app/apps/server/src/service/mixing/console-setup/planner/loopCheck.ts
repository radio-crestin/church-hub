import { channelNow, type Draft, type Input, inputOf } from './draft'
import type { ChannelPlan, InputRole } from '../types'

/** Outputs of this console coming back on a channel (phones, a monitor or bus loopback, a USB return). */
const LOOP_NAME =
  /\b(phones?|headphones?|hp|loop(back)?|lpbk|cue|solo|usb ?(rtn|ret|return)|(mon|monitor|bus|main) ?(out|loop|feed))\b/i

const VOCAL_ROLES: InputRole[] = ['lead-vocal', 'backing-vocal', 'speech']

function leaveRouting(draft: Draft, c: ChannelPlan, why: string): void {
  c.leaveRouting = why
  draft.warnings.push(
    `Ch ${c.channel} ${c.name}: ${why}, so its main and bus assignments and sends stay as they are (assigning it could feed a mix back into itself).`,
  )
}

/** What says a real source is on the input's channel, in words; undefined when nothing does. */
function realSource(draft: Draft, input: Input): string | undefined {
  const link = draft.now?.links.find((l) => l.channel === input.channel)
  if (link) return `${link.why} is linked here`
  if (input.micId) return 'a stage mic is linked here'
  if (input.sourceId) return 'a stage source is linked here'
  if (input.roleGiven && VOCAL_ROLES.includes(input.role))
    return `it was given as a ${input.role.replace('-', ' ')}`
  if (input.performer) return `${input.performer} is on it`
  return undefined
}

/**
 * A channel that carries this console's own output keeps its routing:
 * assigning it to LR or a bus could close a loop. A USB return is a hard
 * reason; the name ("Solo", "Cue") only when nothing says a real source is there.
 */
export function loopCheck(draft: Draft, c: ChannelPlan): void {
  const input = inputOf(draft, c)
  if (channelNow(draft, c.fromChannel)?.usbReturn) {
    leaveRouting(draft, c, 'it plays a USB return')
    return
  }
  if (!LOOP_NAME.test(input.name)) return
  const source = realSource(draft, input)
  if (source) {
    c.why.push(
      `"${input.name}" is a loopback word, but ${source}: routed as ${input.role === 'other' ? 'an input' : `a ${input.role.replace('-', ' ')}`}`,
    )
    return
  }
  leaveRouting(
    draft,
    c,
    `"${input.name}" sounds like an output of this console coming back`,
  )
}
