import { saveMixLayer } from './editMixLayers'
import { readMixLayer } from './readMixLayers'
import type { MixLayer } from './types'
import { readMixState } from '../console/consoleConnection'
import { readMixValues } from '../console/readMixValues'
import type { MixParamValue, MixStrip, MixValue } from '../types'

/** A fader to a tenth of a dB, as a person would set it. */
const tenth = (db: number) => Math.round(db * 10) / 10

const asSaved = (value: MixValue, current: MixParamValue) =>
  ({
    ...value,
    value: typeof current === 'number' ? tenth(current) : current,
  }) as MixValue

/** Every channel's and bus's mute and fader (not the main mix's). */
function everyStripValue(): MixValue[] {
  const { channels, buses } = readMixState()
  const values = (strip: MixStrip): MixValue[] => {
    const target =
      strip.kind === 'bus'
        ? { kind: 'bus' as const, number: strip.number }
        : { kind: 'channel' as const, number: strip.number }
    return [
      { target, param: 'on', value: strip.on },
      { target, param: 'level', value: tenth(strip.level) },
    ]
  }
  return [...channels, ...buses].flatMap(values)
}

/**
 * Saves what the console has now as the default mix: the parameters asked
 * for, else the default's own, else every channel's and bus's mute and fader.
 */
export async function captureDefaultMix(
  params: MixValue[] | null,
): Promise<MixLayer> {
  const chosen = params ?? readMixLayer('default', '')?.values ?? null
  const values = chosen
    ? (await readMixValues(chosen)).map((current, i) =>
        asSaved(chosen[i] as MixValue, current),
      )
    : everyStripValue()
  return saveMixLayer('default', '', values)
}
