import { automationsRequest } from './automationsRequest'
import type { AutomationsGate } from '../types'

/** The groups paused and the automations switched off on this computer. */
export const fetchGate = () => automationsRequest<AutomationsGate>('/gate')
