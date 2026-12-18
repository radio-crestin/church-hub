import { hzText } from './hzText'
import { nullAngleDeg } from './nullAngleDeg'
import { patternGainDb } from './patternGainDb'
import { round } from './round'
import type { MicProfile, PolarPattern, ResponseSummary } from './types'

/** What a mic's curve, pattern and type mean for its channel: EQ, wedges, feedback, phantom. */
export function micAdvice(
  mic: Pick<MicProfile, 'micType' | 'phantomPower'>,
  pattern: PolarPattern | undefined,
  summary: ResponseSummary | null,
  nullsDeg: number[] = [],
): string[] {
  const advice: string[] = []
  if (summary?.presencePeak) {
    const { hz, db } = summary.presencePeak
    advice.push(
      `presence peak +${db} dB around ${hzText(hz)}: it is part of the mic's sound (intelligibility, attack), so keep it unless the source is already harsh; it is also where feedback rings first with a loud wedge, so notch there before cutting anything else`,
    )
  }
  if (summary?.lowCutHz)
    advice.push(
      `built-in bass roll-off (-3 dB at ${hzText(summary.lowCutHz)}): close up, proximity effect fills it back in; set the HPF by ear rather than boosting lows`,
    )
  if (!summary)
    advice.push(
      'no published response curve: start flat and EQ by ear (or import a curve with equipment_import_mic_response)',
    )
  if (pattern) {
    const nullAt = nullsDeg[0] ?? nullAngleDeg(pattern)
    if (nullAt === null)
      advice.push(
        'omni: hears wedges and mains from every side; keep it close to the source and the monitors low',
      )
    else if (nullAt === 180)
      advice.push(
        `${pattern}: least pickup straight behind it (180°): put the wedge there, in line with the mic's back`,
      )
    else
      advice.push(
        `${pattern}: least pickup at ±${nullAt}° (two wedges at about ${180 - nullAt}° either side of straight behind), not straight behind: its rear lobe is only ${-round(patternGainDb(pattern, 180))} dB down`,
      )
  }
  if (mic.micType === 'ribbon')
    advice.push('ribbon: never send phantom power to it')
  else if (mic.phantomPower?.required)
    advice.push('needs phantom power (+48 V) on its input')
  else if (mic.micType === 'dynamic') advice.push('dynamic: no phantom needed')
  return advice
}
