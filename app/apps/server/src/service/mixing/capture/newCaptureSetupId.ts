import { findCaptureSetup } from './findCaptureSetup'
import type { CaptureRoute } from './types'
import { slugify } from '../rooms/slugify'

/** A new id from what doesn't change: the mic and the route (`behringer-ecm8000-mixer`, `…-interface-2`). */
export function newCaptureSetupId(
  micName: string,
  route: CaptureRoute,
): string {
  const base = `${slugify(micName)}-${route === 'mixer' ? 'mixer' : 'interface'}`
  let id = base
  for (let n = 2; findCaptureSetup(id)?.id === id; n++) id = `${base}-${n}`
  return id
}
