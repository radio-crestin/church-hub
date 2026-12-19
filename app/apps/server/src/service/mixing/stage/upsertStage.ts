import type { Stage } from './types'
import { getDatabase } from '../../../db'
import { mixingStages } from '../../../db/schema/mixing-stage'

export function upsertStage(stage: Stage): void {
  const values = {
    mics: JSON.stringify(stage.mics),
    sources: JSON.stringify(stage.sources),
    performers: JSON.stringify(stage.performers),
    singerChanges: JSON.stringify(stage.singerChanges),
    updatedAt: new Date(stage.updatedAt ?? Date.now()),
  }
  getDatabase()
    .insert(mixingStages)
    .values({ roomId: stage.roomId, ...values })
    .onConflictDoUpdate({ target: mixingStages.roomId, set: values })
    .run()
}
