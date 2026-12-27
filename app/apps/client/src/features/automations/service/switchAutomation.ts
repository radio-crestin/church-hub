import { automationsRequest } from './automationsRequest'
import type { AutomationsState } from '../types'

/** Turns an automation of any kind on or off. */
export const switchAutomation = (key: string, enabled: boolean) =>
  automationsRequest<AutomationsState>(
    `/items/${encodeURIComponent(key)}`,
    { enabled },
    'PUT',
  )
