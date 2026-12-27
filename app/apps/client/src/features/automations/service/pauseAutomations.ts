import { automationsRequest } from './automationsRequest'
import type { AutomationsState, AutomationType } from '../types'

/** Pauses these groups, or lets them go on. */
export const pauseAutomations = (types: AutomationType[], paused: boolean) =>
  automationsRequest<AutomationsState>('/paused', { types, paused }, 'PUT')
