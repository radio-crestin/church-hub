import { useMixingTool } from '../../agents/hooks/useMixingTool'
import type { ConsoleSetup } from '../types'

/** The main room's newest console setup (null before the first plan); read again when a setup changes. */
export function useConsoleSetup() {
  return useMixingTool<ConsoleSetup | null>('setup', 'console_setup_get')
}
