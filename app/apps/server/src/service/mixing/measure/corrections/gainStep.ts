import { readMixValues } from '../../console/readMixValues'
import type { MeasureStep } from '../types'

const round1 = (value: number) => Math.round(value * 10) / 10

/** The mix's fader moved by `deltaDb` from where it is now (-90 to +10 dB). */
export async function gainStep(
  eqPrefix: string,
  deltaDb: number,
): Promise<MeasureStep> {
  const address = `${eqPrefix}/mix/fader`
  const [now] = await readMixValues([
    { target: { kind: 'console' }, param: address },
  ])
  const value = round1(Math.max(-90, Math.min(10, Number(now) + deltaDb)))
  return {
    address,
    value,
    purpose: `level match ${deltaDb > 0 ? '+' : ''}${deltaDb} dB`,
  }
}
