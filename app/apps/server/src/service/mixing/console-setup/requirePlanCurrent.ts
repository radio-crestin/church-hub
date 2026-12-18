import { describeSetupDiff } from './settings/describeSetupDiff'
import { overlaySettings } from './settings/overlaySettings'
import type { ConsoleSetup, DiffGroup } from './types'
import { MixingConflictError } from '../console/mixingErrors'
import type { ConsoleKind } from '../types'

/** Each field a diff changes, with the value it had before (the console's own token). */
const beforeValues = (groups: DiffGroup[]) =>
  new Map(
    groups.flatMap((g) =>
      g.categories.flatMap((c) =>
        c.entries.map((e) => [e.address, String(e.oldValue)] as const),
      ),
    ),
  )

/**
 * Refuses a setup whose console moved since it was planned: the diff its
 * settings make on the console now (`lines`, the nodes they touch) must be
 * the one the person reviewed, field for field and from the same values.
 * MixingConflictError (409) when it isn't: plan again.
 */
export function requirePlanCurrent(
  setup: ConsoleSetup,
  lines: string[],
  kind: ConsoleKind,
): void {
  const planned = beforeValues(setup.diff.groups)
  const now = beforeValues(
    describeSetupDiff(
      lines,
      overlaySettings(lines, setup.settings, kind).lines,
      kind,
    ).groups,
  )
  const moved = [...new Set([...planned.keys(), ...now.keys()])].filter(
    (address) => planned.get(address) !== now.get(address),
  )
  if (moved.length === 0) return
  const more = moved.length > 3 ? ` and ${moved.length - 3} more` : ''
  throw new MixingConflictError(
    `The console changed since console setup ${setup.id} was planned (${moved.slice(0, 3).join(', ')}${more}): plan again`,
  )
}
