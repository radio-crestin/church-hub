import { randomUUID } from 'node:crypto'

import { mapState } from './mapState'
import type { MapHighlight, MappedControl } from './types'
import { mixTargetKey } from '../changes/mixValueKey'
import { MixingInputError } from '../console/mixingErrors'
import { consoleMixer } from '../mixers/consoleMixer'
import type { MixerRef } from '../mixers/types'
import { emitMixingEvent } from '../mixingEvents'
import type { MixValue } from '../types'

interface ShowInput {
  agent: string | null
  reason: string
  controls: Omit<MappedControl, 'key'>[]
  changes: MixValue[]
  playbookId?: string | null
  step?: number | null
  /** The mixer it acts on: the connected console when omitted; another one is refused. */
  mixer?: MixerRef
}

/** Outlines the controls an agent is about to touch (and the values it proposes) for the person to see. */
export function showHighlight(input: ShowInput): MapHighlight {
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
  const highlight: MapHighlight = {
    id: randomUUID(),
    agent: input.agent,
    reason: input.reason,
    target: consoleMixer(input.mixer),
    controls,
    changes: input.changes,
    playbookId: input.playbookId ?? null,
    step: input.step ?? null,
    status: input.changes.length > 0 ? 'pending' : 'showing',
    groupId: null,
    skipped: 0,
    at: Date.now(),
  }
  mapState.current = highlight
  emitMixingEvent({ type: 'map' })
  return highlight
}
