import type { ResolvedChange } from './simulateChanges'
import { MixingInputError } from '../../console/mixingErrors'
import { resolveMixValue } from '../../console/resolveMixValue'
import { HOST_FX_KEY } from '../../hostfx/changes/hostFxProposalValue'
import type { MixValueInput } from '../../mcp/schemas'
import { parseTargetKey } from '../../parseTargetKey'
import { readProposal } from '../../proposals/store/readProposal'
import type { ConsoleKind, MixValue } from '../../types'

export interface ChangesSource {
  proposalId?: string
  changes?: MixValueInput[]
}

const hostFxLeft = (what: string) =>
  `Host FX ${what}: the virtual mixer's, after the console; the simulation renders the console channel.`

function resolved(kind: ConsoleKind, value: MixValue): ResolvedChange {
  const { change, address, meta } = resolveMixValue(kind, value)
  return { address, value: change.value, description: meta.description }
}

/**
 * The changes to simulate, as the connected console (`consoleKey`, of `kind`) takes them: a proposal's (one for
 * this console) or the given ones. Host FX values are said, not simulated; a value the console can't take throws.
 */
export function simulationChanges(
  kind: ConsoleKind,
  consoleKey: string,
  from: ChangesSource,
): { changes: ResolvedChange[]; notSimulated: string[] } {
  if (!from.proposalId === !from.changes) {
    throw new MixingInputError(
      'Give the changes to simulate: proposalId (proposal_list), or changes.',
    )
  }
  const notSimulated: string[] = []
  const changes: ResolvedChange[] = []
  if (from.proposalId) {
    const proposal = readProposal(from.proposalId)
    if (
      proposal.target.kind === 'console' &&
      proposal.target.id !== consoleKey
    ) {
      throw new MixingInputError(
        `Proposal ${proposal.id} is for ${proposal.target.name ?? 'another console'}, not the connected one.`,
      )
    }
    for (const value of proposal.changes) {
      if (value.target.kind === 'hostfx') {
        notSimulated.push(hostFxLeft(value.target.label))
      } else {
        changes.push(resolved(kind, value))
      }
    }
  }
  for (const { target, param, value } of from.changes ?? []) {
    if (target.startsWith(HOST_FX_KEY)) {
      notSimulated.push(hostFxLeft(target))
    } else {
      changes.push(
        resolved(kind, { target: parseTargetKey(target), param, value }),
      )
    }
  }
  return { changes, notSimulated }
}
