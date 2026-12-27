import { DEFAULT_MIXING_VIEW } from './isMixingView'
import type { MixingView } from '../types'

/** The address of one of Mixing's views. */
export function mixingViewPath(view: MixingView): string {
  return view === DEFAULT_MIXING_VIEW ? '/mixing' : `/mixing?view=${view}`
}
