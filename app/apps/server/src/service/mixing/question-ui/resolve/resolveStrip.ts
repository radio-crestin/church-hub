import type { z } from 'zod'

import { stripOf } from './stripOf'
import type { stripSchema } from '../schemas/strip'
import type { ShownStripUi, StripValues } from '../types'

type StripInput = z.infer<typeof stripSchema>

function valuesOver(
  base: StripValues,
  given: { level?: number; pan?: number; muted?: boolean } | undefined,
): StripValues {
  return {
    level: given?.level ?? base.level,
    pan: given?.pan ?? base.pan,
    muted: given?.muted ?? base.muted,
  }
}

/** A strip's fader, pan and mute; with `of`, the strip now: shown as it is, or as the before of the agent's. */
export function resolveStrip(ui: StripInput): ShownStripUi {
  const { of, before, name, type, level, pan, muted } = ui
  const given = { level, pan, muted }
  if (!of) {
    const after = valuesOver({ level: 0, pan: null, muted: false }, given)
    return {
      type,
      ...(name && { name }),
      ...after,
      ...(before && { before: valuesOver(after, before) }),
    }
  }
  const strip = stripOf(of)
  const now: StripValues = {
    level: strip.level,
    pan: strip.pan,
    muted: !strip.on,
  }
  const changed = Object.values(given).some((v) => v !== undefined)
  const shownName = name ?? (strip.name || undefined)
  return {
    type,
    ...(shownName && { name: shownName }),
    ...valuesOver(now, given),
    ...(changed && { before: now }),
  }
}
