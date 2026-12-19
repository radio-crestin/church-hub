import { randomUUID } from 'node:crypto'

import { mapState } from './mapState'
import { readHighlight } from './readHighlight'
import type { MapHighlight, MappedControl } from './types'
import { mixTargetKey } from '../changes/mixValueKey'
import { MixingInputError } from '../console/mixingErrors'
import type { ToolCaller } from '../mcp/types'
import { consoleMixer } from '../mixers/consoleMixer'
import type { MixerRef } from '../mixers/types'
import { emitMixingEvent } from '../mixingEvents'
import { saveProposal } from '../proposals/saveProposal'
import type { MixValue } from '../types'

interface ShowInput {
  reason: string
  controls: Omit<MappedControl, 'key'>[]
  changes: MixValue[]
  playbookId?: string | null
  step?: number | null
  /** The mixer it acts on: the connected console when omitted; another one is refused. */
  mixer?: MixerRef
}

/**
 * Outlines the controls an agent is about to touch for the person to see;
 * values it proposes are saved as a proposal, which the person applies or
 * dismisses like any other.
 */
export function showHighlight(
  input: ShowInput,
  caller: Pick<ToolCaller, 'agent' | 'sessionId'>,
): MapHighlight {
  const fromChanges = input.changes.map(({ target, param }) => ({
    target,
    param,
  }))
  const controls = [...input.controls, ...fromChanges].map((control) => ({
    ...control,
    key: mixTargetKey(control.target),
  }))
  if (controls.length === 0) {
    throw new MixingInputError('Give the controls, or the changes, to show')
  }
  const target = consoleMixer(input.mixer)
  const proposal =
    input.changes.length > 0
      ? saveProposal(
          {
            reason: input.reason,
            changes: input.changes,
            mixer: target ? { kind: target.kind, id: target.id } : undefined,
            playbookId: input.playbookId,
            step: input.step,
          },
          caller,
        )
      : null
  mapState.current = {
    id: randomUUID(),
    agent: caller.agent,
    reason: input.reason,
    target,
    controls,
    proposalId: proposal?.id ?? null,
    playbookId: input.playbookId ?? null,
    step: input.step ?? null,
    at: Date.now(),
  }
  emitMixingEvent({ type: 'map' })
  return readHighlight() as MapHighlight
}
