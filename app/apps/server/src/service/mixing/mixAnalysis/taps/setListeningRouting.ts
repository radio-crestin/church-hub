import { LISTENING_OWNER } from './listeningOwner'
import { restoreTapsInTurn } from './restoreTapsInTurn'
import { inConsoleTurn } from '../../changes/consoleTurn'
import { MixingConflictError } from '../../console/mixingErrors'
import { inRoutingTurn } from '../../hostfx/locks/inRoutingTurn'
import { hostFxExtraAddresses } from '../../hostfx/plan/hostFxExtraAddresses'
import { readConsoleRouting } from '../../hostfx/slots/readConsoleRouting'
import type { RoutingChange } from '../../hostfx/types'
import { mixingLogger } from '../../logger'
import { soloLoopConflicts } from '../../monitor/routing/soloLoopConflicts'
import { englishText } from '../../planText/englishText'
import type { PlanText } from '../../planText/planText'
import { currentConsole } from '../../recordings/currentConsole'
import { applyRoutingWithRestore } from '../../routing/applyRoutingWithRestore'
import { claimRouting } from '../../routing/claimRouting'
import type { RoutingSnapshot } from '../../routing/types'
import type { MixWriter } from '../../tools/types'

export interface ListeningPlan {
  changes: RoutingChange[]
  /** What another holder needs set differently: the capture is refused. */
  conflicts?: PlanText[]
}

/**
 * Takes the console's routing for a capture (claimRouting: refused while a recording, the playback, a measurement or
 * a ring-out holds it) and sets what `plan` asks as one change-log group, saving what it overwrote in the capture's
 * restore point first, so restoreTaps (or, after a crash, the console's next connection) puts it back. Planned and
 * applied in the console's routing turn, then its console turn, like a monitor: Host FX, monitors and the solo loop
 * are checked as they are then. On any failure what was written goes back and the routing is freed.
 */
export function setListeningRouting<P extends ListeningPlan>(opts: {
  consoleId: string
  /** Why, for the change log and who asks what holds the routing. */
  label: string
  /** What the plan reads besides the routing and Host FX's own addresses. */
  extra: string[]
  plan: (snapshot: RoutingSnapshot) => P
  writer: MixWriter
  unpaced?: boolean
}): Promise<P> {
  return inRoutingTurn(opts.consoleId, () =>
    inConsoleTurn(() => setInTurn(opts)),
  )
}

async function setInTurn<P extends ListeningPlan>({
  label,
  extra,
  plan: planOn,
  writer,
  unpaced,
}: Parameters<typeof setListeningRouting<P>>[0]): Promise<P> {
  claimRouting(currentConsole().key, { ...LISTENING_OWNER, name: label })
  try {
    const plan = planOn(
      await readConsoleRouting((kind) => [
        ...hostFxExtraAddresses(kind),
        ...extra,
      ]),
    )
    const refused = [
      ...(plan.conflicts ?? []),
      ...(await soloLoopConflicts(plan.changes)),
    ]
    if (refused.length) {
      throw new MixingConflictError(
        `Not captured: it would break other routing. ${refused.map(englishText).join(' ')}`,
        refused[0],
      )
    }
    await applyRoutingWithRestore({
      label,
      owner: LISTENING_OWNER,
      changes: plan.changes.map(({ address, value, from, purpose }) => ({
        address,
        value,
        from: from ?? undefined,
        purpose,
      })),
      writer,
      unpaced,
    })
    return plan
  } catch (error) {
    await restoreTapsInTurn(writer).catch((restoreError: unknown) =>
      mixingLogger.error('Putting back a capture routing failed', {
        error: String(restoreError),
      }),
    )
    throw error
  }
}
