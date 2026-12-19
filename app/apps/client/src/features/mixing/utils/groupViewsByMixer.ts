import { VIEW_MIXER } from './viewMixer'
import type { MixerKind, MixingView } from '../types'

export interface ViewsOnMixer {
  /** The mixer these views work on; null: both. */
  mixer: MixerKind | null
  views: MixingView[]
}

/** The views in their order, in runs that work on the same mixer. */
export function groupViewsByMixer(views: MixingView[]): ViewsOnMixer[] {
  const groups: ViewsOnMixer[] = []
  for (const view of views) {
    const mixer = VIEW_MIXER[view]
    const last = groups.at(-1)
    if (last && last.mixer === mixer) last.views.push(view)
    else groups.push({ mixer, views: [view] })
  }
  return groups
}
