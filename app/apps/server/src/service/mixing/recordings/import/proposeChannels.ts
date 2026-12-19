import { nameScore } from './nameScore'
import type { ChannelCandidate, ProposedChannel } from './types'
import { type PlanText, text } from '../../planText/planText'

/** A track name that is only a number or "Track 3"/"Audio 03"/"Ch 3": that number. */
function numberedName(name: string): number | null {
  const m =
    /^\s*(?:(?:track|audio|ch|channel|input|in|trk)\s*)?0*(\d{1,2})\s*$/i.exec(
      name,
    )
  return m ? Number(m[1]) : null
}

const STAGE_REASON = {
  mic: 'import.micOn',
  source: 'import.sourceOn',
  performer: 'import.performerOn',
} as const

/** One word of three in common: "Lead Vox" and "Vocal Anna". */
const MIN_SCORE = 0.3

/**
 * Proposes the console channel each imported track plays into, each channel used once: the channel whose name, or
 * whose mic, source or performer in the room, matches the track's name ("Kick In" → "KICK"); `byNumber`: track i goes to
 * channel i (a console's own multitrack); the rest in order on the channels left. `leftOf[t]`: track t is the right
 * side of that track, so it goes on the channel after it. `fixed[t]`: already decided (from the input it was
 * recorded from), channel or none; the others are matched around it.
 */
export function proposeChannels(
  tracks: string[],
  candidates: ChannelCandidate[],
  options: {
    byNumber?: boolean
    leftOf?: Array<number | undefined>
    fixed?: Array<ProposedChannel | undefined>
  } = {},
): ProposedChannel[] {
  const { byNumber = false, leftOf = [], fixed = [] } = options
  const result: ProposedChannel[] = tracks.map(
    (_, t) =>
      fixed[t] ?? { channel: null, reason: text('import.noChannelLeft') },
  )
  const at = (t: number) => result[t] as ProposedChannel
  const used = new Set<number>(
    fixed.flatMap((f) => (f?.channel ? [f.channel] : [])),
  )
  const decided = (t: number) => fixed[t] !== undefined
  const channels = candidates.map((c) => c.channel)

  if (byNumber) {
    tracks.forEach((_, i) => {
      if (channels.includes(i + 1)) {
        result[i] = { channel: i + 1, reason: text('import.sameChannel') }
        used.add(i + 1)
      }
    })
    return result
  }

  // Every track against every channel's names: best matches first.
  const pairs: Array<{
    track: number
    channel: number
    score: number
    reason: PlanText
  }> = []
  tracks.forEach((track, t) => {
    for (const c of candidates) {
      const labels = [
        ...(c.name
          ? [
              {
                label: c.name,
                reason: text('import.channelNamed', {
                  channel: c.channel,
                  name: c.name,
                }),
              },
            ]
          : []),
        ...(c.stage ?? []).map((s) => ({
          label: s.name,
          reason: text(STAGE_REASON[s.kind], {
            name: s.name,
            channel: c.channel,
          }),
        })),
      ]
      for (const { label, reason } of labels) {
        const score = nameScore(track, label)
        if (score >= MIN_SCORE)
          pairs.push({ track: t, channel: c.channel, score, reason })
      }
    }
  })
  pairs.sort((a, b) => b.score - a.score || a.channel - b.channel)
  for (const p of pairs) {
    if (
      decided(p.track) ||
      at(p.track).channel !== null ||
      used.has(p.channel) ||
      leftOf[p.track] !== undefined
    ) {
      continue
    }
    result[p.track] = { channel: p.channel, reason: p.reason }
    used.add(p.channel)
  }

  // "Track 3": channel 3, when free.
  tracks.forEach((track, t) => {
    const n = numberedName(track)
    if (
      !decided(t) &&
      at(t).channel === null &&
      n !== null &&
      channels.includes(n) &&
      !used.has(n)
    ) {
      result[t] = { channel: n, reason: text('import.numbered', { n }) }
      used.add(n)
    }
  })

  // The rest, in order, on the free channels that have no name of their own.
  const unnamed = candidates
    .filter((c) => !c.name && !c.stage?.length)
    .map((c) => c.channel)
  const free = [...unnamed, ...channels.filter((c) => !unnamed.includes(c))]
  for (const [t] of tracks.entries()) {
    if (decided(t) || at(t).channel !== null) continue
    // A stereo track's right side: the channel after its left.
    const leftTrack = leftOf[t]
    const left = leftTrack === undefined ? null : at(leftTrack).channel
    if (left !== null && channels.includes(left + 1) && !used.has(left + 1)) {
      result[t] = {
        channel: left + 1,
        reason: text('import.rightSide', { channel: left }),
      }
      used.add(left + 1)
      continue
    }
    const next = free.find((c) => !used.has(c))
    if (next === undefined) {
      result[t] = { channel: null, reason: text('import.noChannelLeft') }
      continue
    }
    result[t] = { channel: next, reason: text('import.nextFree') }
    used.add(next)
  }
  return result
}
