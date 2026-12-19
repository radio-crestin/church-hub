import { mapState } from './mapState'
import { emitMixingEvent } from '../mixingEvents'

/** A proposal was decided: Map mode reads it again when its highlight shows that proposal. */
export function pingIfShown(proposalId: string): void {
  if (mapState.current?.proposalId === proposalId) {
    emitMixingEvent({ type: 'map' })
  }
}
