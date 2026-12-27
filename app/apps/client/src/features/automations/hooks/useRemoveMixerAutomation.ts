import { useAutomationMutation } from './useAutomationMutation'
import { removeMixerAutomation } from '../service/removeMixerAutomation'

/** Deletes a mixer automation. */
export const useRemoveMixerAutomation = () =>
  useAutomationMutation(removeMixerAutomation)
