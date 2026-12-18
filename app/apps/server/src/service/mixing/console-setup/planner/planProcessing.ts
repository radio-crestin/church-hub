import { carry, SECTION_FIELD } from './carry'
import { channelNow, type Draft } from './draft'
import { channelText, setupText } from './setupText'
import type {
  ChannelNow,
  ChannelPlan,
  EqBandNow,
  EqBandPlan,
  ProcessingMode,
  ProcessingSection,
} from '../types'

const SECTION_LABEL: Record<ProcessingSection, string> = {
  hpf: 'HPF',
  eq: 'EQ',
  gate: 'gate',
  comp: 'compressor',
}

/** A band that changes the sound: a cut filter inside the audio band, a bell or shelf off 0 dB. */
function activeBand(b: EqBandNow): boolean {
  if (b.type === 'LCut') return b.hz > 25
  if (b.type === 'HCut') return b.hz < 18000
  return Math.abs(b.gainDb) >= 0.25
}

function sectionsInUse(strip: ChannelNow): ProcessingSection[] {
  return [
    ...(strip.hpf.on ? ['hpf' as const] : []),
    ...(strip.eq.on && strip.eq.bands.some(activeBand) ? ['eq' as const] : []),
    ...(strip.gateOn ? ['gate' as const] : []),
    ...(strip.compOn ? ['comp' as const] : []),
  ]
}

/** A narrow bell cut (Q 6 or more): almost surely a hum or feedback notch found by ear. */
const narrowCut = (b: EqBandNow) =>
  (b.type === 'PEQ' || b.type === 'VEQ') && b.gainDb < 0 && b.q >= 6

const dbText = (db: number) => `${db > 0 ? '+' : ''}${Number(db.toFixed(2))} dB`
const cutText = (b: EqBandNow) =>
  `${Math.round(b.hz)} Hz ${dbText(b.gainDb)} (Q ${Number(b.q.toFixed(1))})`

/** The planned bands go around the narrow cuts; a planned band with no band left is dropped, with a warning. */
function keepNarrowCuts(draft: Draft, c: ChannelPlan, strip: ChannelNow): void {
  const cuts = strip.eq.on ? strip.eq.bands.filter(narrowCut) : []
  if (cuts.length === 0) return
  const reserved = cuts.map((b) => b.band)
  const placed: EqBandPlan[] = c.eq.filter((b) => !reserved.includes(b.band))
  const spare = [1, 2, 3, 4].filter(
    (n) => !reserved.includes(n) && !placed.some((b) => b.band === n),
  )
  for (const b of c.eq.filter((x) => reserved.includes(x.band))) {
    const free = spare.shift()
    if (free === undefined) {
      draft.warnings.push(
        setupText('noEqBand', {
          channel: channelText(c.channel, c.name),
          gain: dbText(b.gainDb),
          hz: b.hz,
        }),
      )
      continue
    }
    placed.push({ ...b, band: free })
  }
  c.eq = placed.sort((a, b) => a.band - b.band)
  c.keptBands = reserved
  if (c.fromChannel !== c.channel)
    carry(c, strip, (field) =>
      reserved.some((n) => field.startsWith(`eq/${n}/`)),
    )
  c.why.push(
    `narrow EQ cut${cuts.length > 1 ? 's' : ''} kept: ${cuts.map((b) => `band ${b.band} ${cutText(b)}`).join(', ')} (a hum or feedback notch found by ear)`,
  )
  draft.processing.cuts.push(
    setupText('cutsOn', {
      channel: channelText(c.channel, c.name),
      cuts: cuts.map(cutText).join(', '),
    }),
  )
}

/**
 * Keeps what a working channel has, by `processing` (default: keep on a
 * named channel, or on every channel when not re-patching; replace on a blank
 * one). A moved input is judged on the strip it comes from and takes what it
 * keeps along. Narrow cuts stay on their bands whatever the mode.
 */
export function planProcessing(
  draft: Draft,
  c: ChannelPlan,
  given?: ProcessingMode,
): void {
  const strip = channelNow(draft, c.fromChannel)
  if (!strip) return
  const inUse = sectionsInUse(strip)
  const mode: ProcessingMode =
    given ?? (!draft.reorder || strip.name ? 'keep' : 'replace')
  const processed = inUse.some((s) => s !== 'hpf')
  const kept: ProcessingSection[] =
    mode === 'keep'
      ? processed
        ? ['hpf', 'eq', 'gate', 'comp']
        : []
      : mode === 'fill-empty'
        ? inUse
        : []
  if (kept.length) {
    c.kept = kept
    if (c.fromChannel !== c.channel)
      carry(c, strip, (field) => kept.some((s) => SECTION_FIELD[s].test(field)))
    if (kept.includes('hpf'))
      c.hpf = {
        on: strip.hpf.on,
        hz: strip.hpf.hz,
        why: 'kept as it is on the console',
      }
    if (kept.includes('eq')) c.eq = []
    if (kept.includes('gate')) delete c.gate
    if (kept.includes('comp')) delete c.comp
    c.why.push(
      mode === 'keep'
        ? 'already processed: its HPF, EQ and dynamics stay as they are'
        : `its ${kept.map((s) => SECTION_LABEL[s]).join(', ')} stay as they are; the rest gets the starting points`,
    )
  }
  const replaced = inUse.filter((s) => s !== 'hpf' && !kept.includes(s))
  if (replaced.length)
    draft.processing.replaced.push(
      setupText('processingOn', {
        channel: channelText(c.channel, c.name),
        sections: replaced.map((s) => setupText(`section.${s}`)),
      }),
    )
  if (!kept.includes('eq')) keepNarrowCuts(draft, c, strip)
}
