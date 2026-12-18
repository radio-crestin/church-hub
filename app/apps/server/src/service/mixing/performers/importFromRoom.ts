import {
  type ImportPlan,
  type MonitorFinder,
  planImportFromRoom,
} from './planImportFromRoom'
import { setPerformer } from './setPerformer'
import { linkStagePerformer } from '../stage'

export interface ImportResult extends ImportPlan {
  created: string[]
  linked: string[]
}

/** Makes (or links) the proposed performers and puts them on the stage with their mics; `only` picks sources or performer ids. */
export function importFromRoom(
  roomId: string | undefined,
  only: string[] | undefined,
  monitorFor?: MonitorFinder,
): ImportResult {
  const plan = planImportFromRoom(roomId, monitorFor)
  const wanted = only?.length
    ? plan.proposals.filter(
        (p) => only.includes(p.sourceId) || only.includes(p.performerId),
      )
    : plan.proposals
  const created: string[] = []
  const linked: string[] = []
  for (const p of wanted) {
    // An existing performer keeps their role, voice and notes: only the stage link is new.
    const performerId =
      p.action === 'create'
        ? setPerformer({
            name: p.name,
            role: p.role,
            ...(p.monitor && { monitor: p.monitor }),
          }).id
        : p.performerId
    linkStagePerformer(plan.roomId, {
      performerId,
      micIds: p.micIds,
      sourceIds: [p.sourceId],
    })
    ;(p.action === 'create' ? created : linked).push(performerId)
  }
  return { ...plan, proposals: wanted, created, linked }
}
