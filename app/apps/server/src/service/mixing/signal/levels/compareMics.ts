import { round1 } from './levelStats'
import type { InputVerdict } from './types'
import { findMicProfile } from '../../equipment/findMicProfile'

/** One mic's result in a line check: enough to compare it with the others later. */
export interface MicResult {
  /** 1-based step of the signal session. */
  step: number
  label: string
  channel: number
  micId?: string
  model?: string
  /** The channel's preamp gain at the time; without it the level can't be normalised. */
  gainDb?: number
  /** The channel's digital trim; taken out with the gain. */
  trimDb?: number
  activeDbfs: number
  peakDbfs: number
  verdict: InputVerdict
  signal: string
  distanceCm?: number
  at: string
}

export interface MicOutlier {
  belowMedianDb: number
  model: string
  comparedWith: number
  /** model: other units of the same model; predicted: the datasheets' sensitivity difference. */
  basis: 'model' | 'predicted'
  advice: string
}

export interface ComparedMic extends MicResult {
  /** activeDbfs with the gain and trim taken out: comparable between channels. */
  normalisedDbfs?: number
  /** The median of the OTHER units of this model (or what the others predict), normalised. */
  modelMedianDbfs?: number
  /** normalisedDbfs - modelMedianDbfs: negative is quieter than its peers. */
  deviationDb?: number
  outlier?: MicOutlier
}

/** Flagged this far under the median of its model (with at least two others)… */
const OUTLIER_DB = 6
/** …or this far under what the other models' sensitivities predict for it. */
const PREDICTION_DB = 8

function normalisedDbfs(result: MicResult): number | undefined {
  return result.gainDb === undefined
    ? undefined
    : round1(result.activeDbfs - result.gainDb - (result.trimDb ?? 0))
}

/** The session's results with this one in: a mic checked again replaces its earlier result. */
export function withResult(
  results: MicResult[],
  result: MicResult,
): MicResult[] {
  const same = (r: MicResult) =>
    r.step === result.step ||
    (result.micId !== undefined && r.micId === result.micId)
  return [...results.filter((r) => !same(r)), result]
}

/** The library's mic for a model; null when it has none or there is no model. */
const micOf = (model: string | undefined) =>
  model ? findMicProfile(model) : null

const modelKey = (result: MicResult) =>
  (micOf(result.model)?.name ?? result.model ?? '').trim().toLowerCase()

/**
 * Compares every mic with the others: with two or more of its own model, with
 * their median (itself left out, so one weak mic can't drag its own line);
 * alone in its model, with what the datasheets predict from the other mics.
 */
export function compareMics(results: MicResult[]): ComparedMic[] {
  const all = results.map((result) => ({
    ...result,
    normalisedDbfs: normalisedDbfs(result),
  }))
  return all.map((result) => {
    if (result.normalisedDbfs === undefined || !modelKey(result)) return result
    const peers = all.filter(
      (other) =>
        other !== result &&
        modelKey(other) === modelKey(result) &&
        other.normalisedDbfs !== undefined,
    )
    if (peers.length >= 2) return againstModel(result, peers)
    return againstPrediction(result, all)
  })
}

function againstModel(result: ComparedMic, peers: ComparedMic[]): ComparedMic {
  const modelMedianDbfs = round1(
    median(peers.map((o) => o.normalisedDbfs as number)),
  )
  const deviationDb = round1(
    (result.normalisedDbfs as number) - modelMedianDbfs,
  )
  const name = result.model as string
  if (deviationDb > -OUTLIER_DB)
    return { ...result, modelMedianDbfs, deviationDb }
  const below = round1(-deviationDb)
  return {
    ...result,
    modelMedianDbfs,
    deviationDb,
    outlier: {
      belowMedianDb: below,
      model: name,
      comparedWith: peers.length,
      basis: 'model',
      advice: `${result.label}'s ${name} is ~${below} dB less sensitive than the other ${peers.length} ${name}s at the same phone distance, with the gain taken out: check the mic (another one of the same model on this cable), the cable (this mic on another cable) and the input (this mic on another channel).`,
    },
  }
}

function againstPrediction(
  result: ComparedMic,
  all: ComparedMic[],
): ComparedMic {
  const mine = micOf(result.model)?.sensitivityDbvPerPa
  if (mine === undefined) return result
  const predictions: number[] = []
  for (const other of all) {
    if (
      other === result ||
      other.normalisedDbfs === undefined ||
      modelKey(other) === modelKey(result)
    )
      continue
    const theirs = micOf(other.model)?.sensitivityDbvPerPa
    if (theirs !== undefined)
      predictions.push(other.normalisedDbfs + mine - theirs)
  }
  if (predictions.length === 0) return result
  const modelMedianDbfs = round1(median(predictions))
  const deviationDb = round1(
    (result.normalisedDbfs as number) - modelMedianDbfs,
  )
  if (deviationDb > -PREDICTION_DB)
    return { ...result, modelMedianDbfs, deviationDb }
  const below = round1(-deviationDb)
  const name = result.model as string
  return {
    ...result,
    modelMedianDbfs,
    deviationDb,
    outlier: {
      belowMedianDb: below,
      model: name,
      comparedWith: predictions.length,
      basis: 'predicted',
      advice: `${result.label}'s ${name} reads ~${below} dB under what its datasheet sensitivity predicts from the other mics in this check, with the gain taken out: check the mic's own switches (pad, low cut) and which side it picks up from, then the cable and the input.`,
    },
  }
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  const at = (i: number) => sorted[i] ?? 0
  return sorted.length % 2 ? at(middle) : (at(middle - 1) + at(middle)) / 2
}
