import { keyId } from './keyId'
import { notifyScreenDesignChanged } from '../../presentation/notifyScreenDesignChanged'
import {
  getAllScreens,
  getScreenById,
  upsertScreen,
} from '../../presentation/screens'
import type { AutomationProvider } from '../list/types'

/** The screens' windows that open with Church Hub. */
export const screenProvider: AutomationProvider = {
  kind: 'screen',
  type: 'screens',
  view: ['displays.view'],
  change: 'displays.edit',
  keepsRunning: true,
  list: () =>
    getAllScreens()
      .filter(({ isActive }) => isActive)
      .map(({ id, name, openOnStartup }) => ({
        key: `screen:${id}`,
        what: { kind: 'screenOpen', screenId: id, name },
        enabled: openOnStartup,
        problems: [],
      })),
  setEnabled: (key, openOnStartup) => {
    const screen = getScreenById(Number(keyId(key)))
    if (!screen) return
    const { id, name, type } = screen
    upsertScreen({ id, name, type, openOnStartup })
    notifyScreenDesignChanged(id)
  },
}
