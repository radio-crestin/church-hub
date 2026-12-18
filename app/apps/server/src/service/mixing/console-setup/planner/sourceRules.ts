// Starting points per source, the way a front-of-house engineer sets a channel
// before the band plays a note. The line check and the soundcheck move them.
import type { CompPlan, EqBandPlan, FxUse, GatePlan, InputRole } from '../types'

export type Family =
  | 'drums'
  | 'bass'
  | 'guitars'
  | 'keys'
  | 'playback'
  | 'vocals'
  | 'speech'
  | 'other'

export interface SourceRule {
  family: Family
  /** Place in the channel order: drums first, vocals last. */
  order: number
  color: string
  /** The X32 scribble strip icon. */
  icon: number
  hpf: { on: boolean; hz: number; why: string }
  eq: EqBandPlan[]
  gate?: GatePlan
  comp?: CompPlan
  /** Pan, audience view, when nothing says where it stands. */
  pan: number
  targetPeakDbfs: [number, number]
  /** FX send levels by effect. */
  fx: Partial<Record<FxUse, number>>
  why: string
}

const band = (
  n: number,
  type: EqBandPlan['type'],
  hz: number,
  gainDb: number,
  q: number,
  why: string,
): EqBandPlan => ({ band: n, type, hz, gainDb, q, why })

const comp = (
  ratio: string,
  thrDb: number,
  attackMs: number,
  releaseMs: number,
  kneeDb: number,
  why: string,
): CompPlan => ({ ratio, thrDb, attackMs, releaseMs, kneeDb, why })

const hpf = (hz: number, why: string, on = true) => ({ on, hz, why })

const PEAK: [number, number] = [-18, -12]
const LINE_PEAK: [number, number] = [-12, -6]

const drum = { family: 'drums' as const, color: 'RD', targetPeakDbfs: PEAK }

export const SOURCE_RULES: Record<InputRole, SourceRule> = {
  kick: {
    ...drum,
    order: 10,
    icon: 2,
    pan: 0,
    fx: {},
    hpf: hpf(35, "below the drum's fundamental there is only stage rumble"),
    eq: [
      band(2, 'PEQ', 380, -4, 1.4, 'boxy cardboard tone'),
      band(3, 'PEQ', 3500, 3, 1.4, 'beater click so it cuts through the bass'),
    ],
    gate: {
      mode: 'EXP3',
      thrDb: -35,
      rangeDb: 18,
      attackMs: 0,
      holdMs: 40,
      releaseMs: 120,
      why: 'a gentle expander keeps the bass amp and toms out of the kick mic without chopping the decay',
    },
    comp: comp(
      '4.0',
      -20,
      15,
      80,
      2,
      'attack after the beater click, release before the next hit',
    ),
    why: 'drums sit on the left of the console, kick first',
  },
  snare: {
    ...drum,
    order: 11,
    icon: 4,
    pan: 0,
    fx: { 'drum-room': -12 },
    hpf: hpf(80, 'the snare has nothing useful below 80 Hz; the kick does'),
    eq: [
      band(2, 'PEQ', 600, -3, 2, 'ring and box'),
      band(3, 'PEQ', 5000, 2, 1.4, 'crack and snares'),
    ],
    comp: comp('4.0', -18, 8, 100, 2, 'evens out ghost notes and rim shots'),
    why: 'no gate: it would cut the ghost notes',
  },
  tom: {
    ...drum,
    order: 13,
    icon: 6,
    pan: 0,
    fx: { 'drum-room': -10 },
    hpf: hpf(60, 'keeps the kick out of the tom mic'),
    eq: [
      band(2, 'PEQ', 400, -4, 1.4, 'boxiness'),
      band(3, 'PEQ', 4000, 2, 1.4, 'stick attack'),
    ],
    gate: {
      mode: 'GATE',
      thrDb: -35,
      rangeDb: 30,
      attackMs: 0,
      holdMs: 60,
      releaseMs: 200,
      why: 'tom mics hear the whole kit and ring with the snare: a gate cleans the low mids while they rest',
    },
    comp: comp('3.0', -18, 10, 120, 2, 'evens out fills'),
    why: 'gated: idle tom mics muddy the kit',
  },
  hihat: {
    ...drum,
    order: 12,
    icon: 9,
    pan: 35,
    fx: {},
    hpf: hpf(
      250,
      'only the cymbal matters; the snare bleed below is in the snare mic already',
    ),
    eq: [band(3, 'PEQ', 1000, -2, 1.4, 'clang')],
    why: 'no compressor: it would pump with the snare bleed',
  },
  overhead: {
    ...drum,
    order: 14,
    icon: 11,
    pan: 0,
    fx: {},
    hpf: hpf(
      150,
      'live overheads are for cymbals; the close mics carry the drums',
    ),
    eq: [band(2, 'PEQ', 400, -2, 1, 'low-mid wash')],
    why: 'a stereo pair, panned wide',
  },
  'drum-room': {
    ...drum,
    order: 15,
    icon: 11,
    pan: 0,
    fx: {},
    hpf: hpf(80, 'room rumble'),
    eq: [band(2, 'PEQ', 300, -3, 1, 'mud from the room')],
    comp: comp(
      '7.0',
      -25,
      20,
      200,
      2,
      'squashed room mics give size without level',
    ),
    why: 'room mics are size, kept low',
  },
  percussion: {
    ...drum,
    order: 16,
    icon: 14,
    pan: -40,
    fx: { 'drum-room': -15 },
    hpf: hpf(100, 'hand percussion has little below 100 Hz'),
    eq: [],
    why: 'with the drums',
  },
  bass: {
    family: 'bass',
    order: 20,
    color: 'MG',
    icon: 17,
    pan: 0,
    targetPeakDbfs: PEAK,
    fx: {},
    hpf: hpf(35, "subsonic energy eats headroom and the subs can't play it"),
    eq: [
      band(2, 'PEQ', 250, -3, 1.2, 'mud that fights the kick'),
      band(3, 'PEQ', 800, 2, 1.4, 'growl so it reads on small speakers'),
    ],
    comp: comp('4.0', -20, 20, 150, 3, 'a steady low end under the kick'),
    why: 'centred: low frequencies belong in the middle',
  },
  'electric-guitar': {
    family: 'guitars',
    order: 30,
    color: 'YE',
    icon: 25,
    pan: 0,
    targetPeakDbfs: PEAK,
    fx: {},
    hpf: hpf(100, 'cabinet thump the bass already covers'),
    eq: [
      band(2, 'PEQ', 300, -2, 1.2, 'mud'),
      band(3, 'PEQ', 3500, -2, 2, 'fizz from a close-miked cabinet'),
    ],
    why: 'no compressor: a driven amp is compressed already',
  },
  'acoustic-guitar': {
    family: 'guitars',
    order: 31,
    color: 'YE',
    icon: 23,
    pan: 0,
    targetPeakDbfs: PEAK,
    fx: { 'vocal-plate': -18 },
    hpf: hpf(100, 'body boom and handling noise'),
    eq: [
      band(2, 'PEQ', 200, -3, 1.2, 'boom'),
      band(3, 'PEQ', 5000, 2, 1.2, 'string detail'),
    ],
    comp: comp('3.0', -18, 15, 150, 3, 'strumming peaks'),
    why: 'a little plate blends it with the vocals',
  },
  keys: {
    family: 'keys',
    order: 40,
    color: 'GN',
    icon: 30,
    pan: 0,
    targetPeakDbfs: PEAK,
    fx: { hall: -20 },
    hpf: hpf(50, 'left-hand bass lines fight the bass guitar'),
    eq: [band(2, 'PEQ', 300, -2, 1, 'low-mid build-up with the guitars')],
    why: 'no compressor: keyboards are even already',
  },
  piano: {
    family: 'keys',
    order: 41,
    color: 'GN',
    icon: 27,
    pan: 0,
    targetPeakDbfs: PEAK,
    fx: { hall: -18 },
    hpf: hpf(70, 'lid and pedal thumps'),
    eq: [band(2, 'PEQ', 250, -2, 1, 'boom under the lid')],
    why: 'stereo when it has two mics',
  },
  playback: {
    family: 'playback',
    order: 50,
    color: 'WH',
    icon: 62,
    pan: 0,
    targetPeakDbfs: LINE_PEAK,
    fx: {},
    hpf: hpf(20, 'mastered audio: leave it alone', false),
    eq: [],
    why: 'tracks and walk-in music: flat, no FX',
  },
  click: {
    family: 'playback',
    order: 51,
    color: 'WHi',
    icon: 62,
    pan: 0,
    targetPeakDbfs: LINE_PEAK,
    fx: {},
    hpf: hpf(20, 'a click is not processed', false),
    eq: [],
    why: 'in-ears only: never in the PA',
  },
  'lead-vocal': {
    family: 'vocals',
    order: 60,
    color: 'CY',
    icon: 50,
    pan: 0,
    targetPeakDbfs: PEAK,
    fx: { 'vocal-plate': -10, 'vocal-delay': -16 },
    hpf: hpf(
      100,
      'proximity boom and handling noise; most voices start above 100 Hz',
    ),
    eq: [
      band(2, 'PEQ', 300, -3, 1.5, 'proximity mud'),
      band(4, 'HShv', 10000, 1, 0.7, 'air'),
    ],
    comp: comp(
      '3.0',
      -18,
      10,
      100,
      3,
      '3–6 dB of reduction keeps a voice on top of the band',
    ),
    why: 'vocals on the right of the console, lead first, centred',
  },
  'backing-vocal': {
    family: 'vocals',
    order: 61,
    color: 'BL',
    icon: 50,
    pan: 0,
    targetPeakDbfs: PEAK,
    fx: { 'vocal-plate': -12 },
    hpf: hpf(
      150,
      'higher than the lead: backing vocals need less body and must not crowd it',
    ),
    eq: [
      band(2, 'PEQ', 350, -3, 1.5, 'mud'),
      band(3, 'PEQ', 3000, -2, 1.4, "sits behind the lead's presence"),
    ],
    comp: comp(
      '4.0',
      -20,
      5,
      80,
      3,
      'firmer than the lead so the blend stays even',
    ),
    why: 'spread a little left and right of the lead',
  },
  speech: {
    family: 'speech',
    order: 70,
    color: 'WH',
    icon: 52,
    pan: 0,
    targetPeakDbfs: PEAK,
    fx: {},
    hpf: hpf(120, 'speech needs no low end; it only adds boom and feedback'),
    eq: [
      band(2, 'PEQ', 250, -3, 1.4, 'boom'),
      band(3, 'PEQ', 3000, 2, 1.4, 'intelligibility'),
    ],
    comp: comp('3.0', -20, 10, 120, 3, 'quiet and loud talkers alike'),
    why: 'the pulpit and announcements: dry, centred',
  },
  other: {
    family: 'other',
    order: 80,
    color: 'WH',
    icon: 1,
    pan: 0,
    targetPeakDbfs: PEAK,
    fx: {},
    hpf: hpf(80, 'a safe default for an unknown source'),
    eq: [],
    why: 'an unknown source: neutral',
  },
}
