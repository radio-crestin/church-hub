import type {
  MeasurementCorrections,
  SpeakerCorrectionPlan,
} from '../store/types'

/**
 * corrections.json's plans and overrides after an apply: the speakers just
 * corrected take the new plan and override (or none), the others keep what
 * an earlier apply set, so applying one speaker at a time keeps them all.
 */
export function mergeBySpeaker(
  earlier: MeasurementCorrections | null,
  plans: SpeakerCorrectionPlan[],
  override: MeasurementCorrections['override'],
): Pick<MeasurementCorrections, 'plans' | 'override'> {
  const now = new Set(plans.map((p) => p.speakerId))
  const kept = Object.entries(earlier?.override ?? {}).filter(
    ([speakerId]) => !now.has(speakerId),
  )
  const merged = { ...Object.fromEntries(kept), ...override }
  return {
    plans: [
      ...(earlier?.plans ?? []).filter((p) => !now.has(p.speakerId)),
      ...plans,
    ],
    ...(Object.keys(merged).length > 0 && { override: merged }),
  }
}
