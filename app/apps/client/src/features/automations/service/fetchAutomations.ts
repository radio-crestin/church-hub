import { automationsRequest } from './automationsRequest'
import type { AutomationsState } from '../types'

/** Everything Church Hub does by itself that this person may see. */
export const fetchAutomations = () => automationsRequest<AutomationsState>('')
