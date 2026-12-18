import type { TFunction } from 'i18next'

import type { ListenTake } from '../types'

/** The plan labels a listen's strip kinds are said with; the others keep the console's own words. */
const LABELS: Record<string, string> = {
  channel: 'plan.label.ch',
  bus: 'plan.label.bus',
  matrix: 'plan.label.matrix',
  fxreturn: 'plan.label.fxReturn',
  fxsend: 'plan.label.fxSend',
}

/** The strip a listen heard, in the person's language ("Canalul 5"), else as the console names it ("Main LR"). */
export function listenTargetLabel(
  target: ListenTake['target'],
  t: TFunction<'mixing'>,
): string {
  const key = LABELS[target.kind]
  return key && target.number !== null
    ? t(key, { n: target.number })
    : target.label
}
