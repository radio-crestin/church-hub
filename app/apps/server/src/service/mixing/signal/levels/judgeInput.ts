import { round1, STEADY_FRACTION } from './levelStats'
import {
  type ExpectedLevel,
  expectedPhoneDbfs,
  micOwnCauses,
  PHONE_VOLUME_NOTE,
  WEAK_AGAINST_EXPECTED_DB,
} from './phoneLevels'
import type {
  ChannelLevels,
  InputCheck,
  InputSource,
  InputVerdict,
} from './types'
import type { MicLookup } from '../../equipment/types'

const TARGET_PEAK_DBFS = -18
/** A target this far under a louder channel and at its own floor is plugged in somewhere else. */
const PATCHING_GAP_DB = 22
/** "At its own noise floor": within this much of it. */
const NEAR_FLOOR_DB = 6
/** Under this, a channel has nothing on it whatever its floor reads. */
const SILENT_DBFS = -60

export interface JudgeOptions {
  /** The mic on this channel, for the expected level and for naming its own switches. */
  mic?: MicLookup
  /** The channel's preamp gain, read at the time. */
  gainDb?: number
  /** The channel's digital trim (X32 preamp/trim): counted with the gain. */
  trimDb?: number
  /** What makes the sound (default the phone): only a phone has an expected level, and the advice differs. */
  source?: InputSource
  /** 'reference': listed only to compare, judged on its own level, never on patching. */
  role?: 'target' | 'reference'
  /** False when nothing said which channel is under test: no patching check for anyone. */
  patchingChecked?: boolean
}

/** Said when nothing said which channel the sound is meant for. */
export const NO_TARGET_NOTE =
  'No target given: patching was not checked. Pass target (the channel the sound is meant for) and reference (channels listed only to compare) to have it checked.'

/**
 * Judges the channel a phone plays into: is the sound there, on the right
 * channel, at the level this mic at this gain should give? Bleed is not a
 * patching mistake: only a target at its own noise floor while another channel
 * is far louder is plugged in somewhere else.
 */
export function judgeInput(
  target: ChannelLevels,
  others: ChannelLevels[],
  options: JudgeOptions = {},
): InputCheck {
  const source = options.source ?? 'phone'
  const role = options.role ?? 'target'
  const patchingChecked = options.patchingChecked ?? true
  const gain =
    options.gainDb === undefined
      ? undefined
      : options.gainDb + (options.trimDb ?? 0)
  const expected =
    source === 'phone' ? expectedPhoneDbfs(options.mic, gain) : undefined
  const active = activeOf(target)
  const verdict = verdictOf(target, expected)
  const louder = others
    .filter(
      (o) =>
        o.channel !== target.channel &&
        activeOf(o) > active + 10 &&
        o.peakDbfs > -60,
    )
    .sort((a, b) => activeOf(b) - activeOf(a))[0]
  const patching =
    louder !== undefined &&
    role === 'target' &&
    patchingChecked &&
    atItsOwnFloor(target) &&
    activeOf(louder) - active >= PATCHING_GAP_DB
  const trim = Math.round((TARGET_PEAK_DBFS - target.peakDbfs) * 4) / 4
  const check: InputCheck = {
    channel: target.channel,
    ...(role === 'reference' && { role }),
    level: {
      peakDbfs: round1(target.peakDbfs),
      activeDbfs: round1(active),
      ...(target.noiseFloorDbfs !== undefined && {
        noiseFloorDbfs: round1(target.noiseFloorDbfs),
      }),
      ...(target.activeFraction !== undefined && {
        activeFraction: Math.round(target.activeFraction * 100) / 100,
      }),
      ...(expected && {
        expectedDbfs: round1(expected.expectedDbfs),
        versusExpectedDb: round1(active - expected.expectedDbfs),
      }),
      ...(options.gainDb !== undefined && { gainDb: options.gainDb }),
      ...(options.trimDb ? { trimDb: options.trimDb } : {}),
    },
    averageDbfs: round1(target.averageDbfs),
    verdict,
    ...(patching && { louderOn: louder.channel }),
    ...(!patching &&
      louder && {
        [role === 'target' ? 'bleed' : 'louderReference']: {
          from: louder.channel,
          belowDb: round1(activeOf(louder) - active),
        },
      }),
    ...(verdict !== 'no-signal' &&
      Math.abs(trim) >= 3 && { suggestedTrimDb: trim }),
    advice: '',
    ...(role === 'target' && !patchingChecked && { note: NO_TARGET_NOTE }),
  }
  check.advice = advise(check, source, options.mic, expected)
  return check
}

/** The active level, falling back to the peak when the readings weren't kept. */
export function activeOf(levels: ChannelLevels): number {
  return levels.activeDbfs ?? levels.peakDbfs
}

function verdictOf(
  target: ChannelLevels,
  expected: ExpectedLevel | undefined,
): InputVerdict {
  const active = activeOf(target)
  if (
    target.peakDbfs < SILENT_DBFS ||
    (atItsOwnFloor(target) && target.peakDbfs < -40)
  )
    return 'no-signal'
  if (target.peakDbfs >= -1) return 'clipping'
  if (target.peakDbfs >= -9) return 'hot'
  if (
    target.activeFraction !== undefined &&
    target.activeFraction < STEADY_FRACTION
  )
    return 'unsteady'
  if (expected) {
    const delta = active - expected.expectedDbfs
    if (delta > 12) return 'hot'
    if (delta >= -8) return 'ok'
    if (delta >= -20) return 'low'
    return 'too-low'
  }
  // No profile for this mic: fixed bands on the peak.
  return target.peakDbfs < -40
    ? 'too-low'
    : target.peakDbfs < -26
      ? 'low'
      : 'ok'
}

/**
 * Nothing of its own: within a few dB of a floor read before the source
 * started, or simply silent. A floor taken from the window itself is the
 * signal for a steady source, so then only silence counts.
 */
function atItsOwnFloor(levels: ChannelLevels): boolean {
  const active = activeOf(levels)
  if (levels.noiseFloorDbfs === undefined || !levels.floorFromPreRoll)
    return active < SILENT_DBFS
  return active - levels.noiseFloorDbfs <= NEAR_FLOOR_DB || active < SILENT_DBFS
}

function advise(
  check: InputCheck,
  source: InputSource,
  mic: MicLookup | undefined,
  expected: ExpectedLevel | undefined,
): string {
  if (check.role === 'reference') {
    const heard = check.louderReference
      ? ` It hears channel ${check.louderReference.from}'s source ${check.louderReference.belowDb} dB lower: that is bleed from the next mic, not a patching problem.`
      : ''
    return `Listed for comparison only, not checked for patching.${heard}`
  }
  if (check.louderOn !== undefined) {
    return `Nothing of its own here (it sits at its noise floor) while channel ${check.louderOn} is loud: it is coming in on channel ${check.louderOn} instead. Check which input this mic is plugged into, and which channel that input is patched to.`
  }
  const bleed = check.bleed
    ? ` It also hears channel ${check.bleed.from}'s source ${check.bleed.belowDb} dB lower: that is bleed from the next mic, not a patching problem.`
    : ''
  if (source !== 'phone') return soundAdvice(check.verdict) + bleed
  switch (check.verdict) {
    case 'no-signal':
      return `Nothing is coming in: is the phone playing, is the mic switched on, and does it need phantom power? ${PHONE_VOLUME_NOTE}${bleed}`
    case 'unsteady':
      return `The signal came and went: hold the phone still at the grille for the whole test, and don't walk while it plays.${bleed}`
    case 'too-low':
    case 'low':
      return weakAdvice(check, mic, expected) + bleed
    case 'ok':
      return `Good, that is coming in nicely.${bleed}`
    case 'hot':
      return `Loud: move the phone back a little, or turn it down a step.${bleed}`
    case 'clipping':
      return `Too loud, it distorts: turn the phone down a step or move it further away.${bleed}`
  }
}

/** The advice for a performer or the USB test signal: the gain is what moves. */
function soundAdvice(verdict: InputVerdict): string {
  switch (verdict) {
    case 'no-signal':
      return 'Nothing is coming in: check the cable, the input and phantom power.'
    case 'unsteady':
      return 'The signal came and went: it was only there part of the time.'
    case 'too-low':
      return 'Very quiet: raise the gain.'
    case 'low':
      return 'A bit low: raise the gain a few dB.'
    case 'ok':
      return 'Good level.'
    case 'hot':
      return 'Hot: lower the gain a few dB.'
    case 'clipping':
      return 'Clipping: lower the gain now.'
  }
}

/** Why a mic is quiet, in the order an engineer checks: its own switches and pickup side, the cable, the input, then "come closer". */
export function weakAdvice(
  check: InputCheck,
  mic: MicLookup | undefined,
  expected: ExpectedLevel | undefined,
): string {
  const below = check.level.versusExpectedDb
  if (!isWeak(check)) return `A bit quiet for this mic. ${PHONE_VOLUME_NOTE}`
  const against = check.outlier
    ? `${check.outlier.belowMedianDb} dB under the other ${check.outlier.model}s in this check, with the gain taken out`
    : below !== undefined
      ? `${Math.abs(below)} dB under what a ${expected?.model ?? 'mic like this'} should give at this gain`
      : 'far quieter than a mic like this should be with the phone at the grille'
  return `This mic is ${against}. Check, in this order: ${micOwnCauses(mic).join('; ')}; then the cable (this mic on another cable), then the input (this mic on another channel). Only after that is it worth moving the phone closer. ${PHONE_VOLUME_NOTE}`
}

/** Weak enough that the mic, not the phone's distance, is the suspect. */
export function isWeak(check: InputCheck): boolean {
  const below = check.level.versusExpectedDb
  return (
    check.outlier !== undefined ||
    check.verdict === 'too-low' ||
    (below !== undefined && below <= -WEAK_AGAINST_EXPECTED_DB)
  )
}
