import type { TerminalCaller } from './TerminalCaller'
import {
  readTerminalSettings,
  TERMINAL_SETTINGS_KEY,
  type TerminalSettings,
} from './terminalSettings'
import { upsertSetting } from '../../../settings'
import { MixingPermissionError } from '../../console/mixingErrors'
import { notifyTerminalsChanged } from '../notifyTerminalsChanged'
import { closeRemoteViewers } from '../stream/terminalSocket'

/** Whether this caller may change the terminal settings: an administrator, at this computer. */
export const canChangeTerminalSettings = (caller: TerminalCaller) =>
  caller.kind === 'user' && caller.admin && caller.local

/**
 * Saves who may reach the terminals. Only an administrator at this computer
 * changes it (a sniffed cookie elsewhere must not turn it on); turned off,
 * every viewer on another device is let go at once.
 */
export function upsertTerminalSettings(
  change: Partial<TerminalSettings>,
  caller: TerminalCaller,
): TerminalSettings {
  if (!canChangeTerminalSettings(caller)) {
    throw new MixingPermissionError(
      'Only an administrator at this computer can change who reaches the terminals',
    )
  }
  const next = { ...readTerminalSettings(), ...change }
  const result = upsertSetting('app_settings', {
    key: TERMINAL_SETTINGS_KEY,
    value: JSON.stringify(next),
  })
  if (!result.success) {
    throw new Error(`Saving the terminal setting failed: ${result.error}`)
  }
  if (!next.otherDevices) closeRemoteViewers()
  notifyTerminalsChanged()
  return next
}
