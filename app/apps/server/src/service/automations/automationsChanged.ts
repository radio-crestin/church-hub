import { broadcastAutomationsChanged } from '../../websocket'

/** Open pages read the automations (or what they did) again. */
export const automationsChanged = () => broadcastAutomationsChanged()
