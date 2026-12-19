import { useMixingMutation } from './useMixingMutation'
import { connectSavedConsole } from '../service/connectSavedConsole'
import { forgetSavedConsole } from '../service/forgetSavedConsole'
import { renameSavedConsole } from '../service/renameSavedConsole'

/** Connect, rename or forget a saved console; one at a time. */
export function useSavedConsoleActions() {
  return {
    connect: useMixingMutation(connectSavedConsole, 'consoles'),
    rename: useMixingMutation(renameSavedConsole, 'consoles'),
    forget: useMixingMutation(forgetSavedConsole, 'consoles'),
  }
}
