import { micPatterns } from '../micProfiles/micPatterns'
import type { MicProfile } from '../micProfiles/types'

/**
 * What a phone held at a mic's grille should read on that mic's channel. The
 * anchor: an SM58 (-56 dBV/Pa) with a phone about 10 cm from the grille, loud
 * but clean, reads about -30 dBFS active at 30 dB of preamp gain, so -60 dBFS
 * at 0 dB. Measured on an XR18 line check (three SM58s, the voice signal), not
 * with an SPL meter: it folds the phone, the distance and the console into one
 * number.
 */
export const PHONE_REFERENCE = {
  dbfsAtZeroGain: -60,
  sensitivityDbvPerPa: -56,
  distanceCm: 10,
} as const

export interface ExpectedLevel {
  /** The active level this mic should read at this gain, dBFS. */
  expectedDbfs: number
  /** The model it was worked out for. */
  model: string
}

/** What this mic at this gain should read with the phone at the grille; undefined without a profile or a gain. */
export function expectedPhoneDbfs(
  mic: MicProfile | undefined,
  gainDb: number | undefined,
): ExpectedLevel | undefined {
  if (!mic || gainDb === undefined || mic.sensitivityDbvPerPa === undefined)
    return undefined
  return {
    expectedDbfs:
      PHONE_REFERENCE.dbfsAtZeroGain +
      (mic.sensitivityDbvPerPa - PHONE_REFERENCE.sensitivityDbvPerPa) +
      gainDb,
    model: mic.name,
  }
}

/** How far under its expected level a mic has to be before its own switches and pickup side are suspect. */
export const WEAK_AGAINST_EXPECTED_DB = 8

/**
 * The mic's own reasons for being quiet, in the order an engineer checks them:
 * a pad, a low cut, the side it picks up from, a transmitter's gain switch.
 */
export function micOwnCauses(mic: MicProfile | undefined): string[] {
  if (!mic) {
    return [
      'a pad or low-cut switch on the mic body (many condensers and wireless transmitters have one)',
      'the side the mic picks up from (a side-address mic hears the side with the logo, not the top)',
    ]
  }
  const causes: string[] = []
  const switches = mic.switches ?? []
  const pad = switches.find((s) => /pad|-\s*\d+\s*dB|attenuat/i.test(s))
  if (pad)
    causes.push(
      `its pad switch (${pad}): a pad on the mic body takes the level straight down`,
    )
  const lowCut = switches.find((s) =>
    /low[\s-]?cut|roll[\s-]?off|high[\s-]?pass|bass/i.test(s),
  )
  if (lowCut)
    causes.push(
      `its low-cut switch (${lowCut}), which also thins what little a phone speaker gives`,
    )
  const gainSwitch = switches.find((s) => /gain|sensitivity/i.test(s))
  if (gainSwitch) causes.push(`the transmitter's gain switch (${gainSwitch})`)
  if (mic.micType === 'condenser' && mic.diaphragm === 'large') {
    causes.push(
      'the side it picks up from: a side-address condenser hears the side with the logo, not the top',
    )
  } else if (micPatterns(mic).includes('figure-8')) {
    causes.push(
      'which way it faces: a figure-8 is deaf at 90°, so a phone at the side of the capsule hears almost nothing',
    )
  }
  if (!causes.length) {
    causes.push(
      'a pad or low-cut switch on the mic body, and which side of the capsule it picks up from',
    )
  }
  return causes
}

/** What to tell the person holding the phone about its volume: never "all the way up". */
export const PHONE_VOLUME_NOTE =
  'Turn the phone up until it is loud but still clean (not distorting), and keep that same volume for every mic: that is what lets the mics be compared.'

/** What a phone speaker can't do, for every conclusion drawn with one. */
export const PHONE_SPEAKER_NOTE =
  'A phone speaker gives little below about 300 Hz and almost nothing below 150 Hz, so this checks the mic, its channel and its level, not its low end: judge the low end, the HPF and proximity effect with the real source (the singer, the instrument) or the PA.'

/** One listening window of the same mic, for the distortion check. */
export interface Attempt {
  activeDbfs: number
  peakDbfs: number
}

const SWING_DB = 6
const CREST_DB = 3
const LOUD_DBFS = -9

/**
 * Whether the phone itself is the problem: a speaker pushed too hard limits,
 * so the level pumps up and down between windows although nothing moved, or
 * its peaks collapse onto the body of the signal. A level that only rises is
 * the user walking closer, so it takes a change of direction.
 */
export function distortionWarning(attempts: Attempt[]): string | undefined {
  if (attempts.length >= 3) {
    const levels = attempts.map((a) => a.activeDbfs)
    const deltas = levels.slice(1).map((db, i) => db - (levels[i] ?? db))
    if (
      deltas.some((d) => d >= SWING_DB) &&
      deltas.some((d) => d <= -SWING_DB)
    ) {
      const swing = Math.max(...levels) - Math.min(...levels)
      return `The level went up and down by ${Math.round(swing)} dB between windows rather than settling: the phone may be limiting. Turn it down a step and check again.`
    }
  }
  const last = attempts[attempts.length - 1]
  if (
    last &&
    last.peakDbfs > LOUD_DBFS &&
    last.peakDbfs - last.activeDbfs < CREST_DB
  ) {
    return "It is loud and its peaks have collapsed onto the body of the signal, which is what a phone speaker's limiter does: turn the phone down a step and check again."
  }
  return undefined
}
