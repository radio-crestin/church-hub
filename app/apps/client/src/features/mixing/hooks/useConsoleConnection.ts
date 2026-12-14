import { useMixingMutation } from './useMixingMutation'
import { connectConsole } from '../service/connectConsole'
import { disconnectConsole } from '../service/disconnectConsole'

/** Connects to a console or forgets it. */
export function useConsoleConnection() {
  return {
    connect: useMixingMutation(connectConsole),
    disconnect: useMixingMutation(disconnectConsole),
  }
}
