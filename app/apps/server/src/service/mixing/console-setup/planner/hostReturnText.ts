import { type PlanText, text } from '../../planText/planText'
import type { HostReturnTo } from '../types'

/** Where a Host FX effect comes back, in words: "Ch 31–32", "the aux return", "FX return 2". */
export function hostReturnText(returnTo: HostReturnTo): PlanText {
  if (returnTo === 'aux') return text('label.auxReturn')
  if (typeof returnTo === 'object')
    return text('label.fxReturn', { n: returnTo.number })
  return text('setup.hostFxChannels', { first: returnTo, second: returnTo + 1 })
}
