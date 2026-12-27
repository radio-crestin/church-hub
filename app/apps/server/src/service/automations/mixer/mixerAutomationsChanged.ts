import { followMixers } from './followMixers'
import { automationsChanged } from '../automationsChanged'

/** Open pages read the automations again, and the mixers follow the change at once. */
export function mixerAutomationsChanged(): void {
  automationsChanged()
  void followMixers({ kind: 'edited' })
}
