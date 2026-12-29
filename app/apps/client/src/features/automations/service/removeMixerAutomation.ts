import { automationsRequest } from './automationsRequest'

/** Removes a mixer automation; what it set now goes back. */
export const removeMixerAutomation = (id: number) =>
  automationsRequest<unknown>(`/mixer/${id}`, undefined, 'DELETE')
