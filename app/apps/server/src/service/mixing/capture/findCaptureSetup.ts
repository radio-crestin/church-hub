import { readCaptureSetups } from './readCaptureSetups'
import type { CaptureSetup } from './types'
import { slugify } from '../rooms/slugify'

/** The setup an id or a name stands for: its id, its name, or a name it had; undefined when none. */
export function findCaptureSetup(idOrName: string): CaptureSetup | undefined {
  const slug = slugify(idOrName)
  const all = readCaptureSetups()
  return (
    all.find((s) => s.id === idOrName || s.id === slug) ??
    all.find((s) => slugify(s.name) === slug) ??
    all.find((s) => s.previousNames.some((name) => slugify(name) === slug))
  )
}
