import type { MixingView, SetupSection } from '../../types'

/** Where a step's `**Opens:**` place is: a Mixing view, or a section of its Settings. */
export function stepPlaceSearch(place: string): {
  view: MixingView
  section?: SetupSection
} {
  const [view, section] = place.split('/') as [MixingView, SetupSection?]
  return section ? { view, section } : { view }
}
