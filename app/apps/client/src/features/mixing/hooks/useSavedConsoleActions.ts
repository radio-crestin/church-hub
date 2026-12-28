import { useConnectSavedConsole } from './useConnectSavedConsole'
import { useMixingMutation } from './useMixingMutation'
import { renameSavedConsole } from '../service/renameSavedConsole'

/** Connect or rename a saved console; one at a time. */
export function useSavedConsoleActions() {
  return {
    connect: useConnectSavedConsole(),
    rename: useMixingMutation(renameSavedConsole, 'consoles'),
  }
}
