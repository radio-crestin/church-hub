import { useAutomationsStateMutation } from './useAutomationsStateMutation'
import { switchAutomation } from '../service/switchAutomation'

/** Turns an automation on or off. */
export const useSwitchAutomation = () =>
  useAutomationsStateMutation(
    ({ key, enabled }: { key: string; enabled: boolean }) =>
      switchAutomation(key, enabled),
  )
