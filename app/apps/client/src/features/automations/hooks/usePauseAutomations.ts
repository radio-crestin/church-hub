import { useAutomationsStateMutation } from './useAutomationsStateMutation'
import { pauseAutomations } from '../service/pauseAutomations'
import type { AutomationType } from '../types'

/** Pauses groups of automations, or lets them go on. */
export const usePauseAutomations = () =>
  useAutomationsStateMutation(
    ({ types, paused }: { types: AutomationType[]; paused: boolean }) =>
      pauseAutomations(types, paused),
  )
