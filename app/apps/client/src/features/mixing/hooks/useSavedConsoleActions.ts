import { useMixingMutation } from './useMixingMutation'
import { connectSavedConsole } from '../service/connectSavedConsole'
import { renameSavedConsole } from '../service/renameSavedConsole'

/** Connect or rename a saved console; one at a time. */
export function useSavedConsoleActions() {
  return {
    connect: useMixingMutation(connectSavedConsole, 'consoles'),
    rename: useMixingMutation(renameSavedConsole, 'consoles'),
  }
}
