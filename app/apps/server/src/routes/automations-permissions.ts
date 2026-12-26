import type { RoutePermission } from '../middleware/route-permissions'
import type { Permission } from '../service/users'

const AU = '/api/automations'

/** One automation of any kind, by its key (URL-encoded). */
export const ITEM_PATH = /^\/api\/automations\/items\/([^/]+)$/
export const MIXER_AUTOMATION_PATH = /^\/api\/automations\/mixer\/(\d+)$/
export const UNDO_PATH = /^\/api\/automations\/runs\/(\d+)\/undo$/

/** Whoever may see at least one kind of automation. */
const SOME_AUTOMATION: Permission[] = [
  'mixing.view',
  'settings.view',
  'settings.edit',
  'livestream.use',
  'programs.view',
  'displays.view',
  'music.use',
]

/**
 * Who may use Automations. The list and the history open for whoever may see
 * one kind, and hold only the kinds they may see; a switch and a pause ask,
 * kind by kind, for what changing it in its own settings needs
 * (switchAutomation, pauseAutomations). A mixer's automations need
 * `mixing.control`, like moving its faders.
 */
export const AUTOMATIONS_PERMISSIONS: RoutePermission[] = [
  { method: 'GET', path: AU, permission: SOME_AUTOMATION },
  { method: 'GET', path: `${AU}/gate`, permission: SOME_AUTOMATION },
  { method: 'GET', path: `${AU}/runs`, permission: SOME_AUTOMATION },
  { method: 'PUT', path: `${AU}/paused`, permission: SOME_AUTOMATION },
  { method: 'PUT', path: ITEM_PATH, permission: SOME_AUTOMATION },
  { method: 'POST', path: UNDO_PATH, permission: 'mixing.control' },
  { method: 'POST', path: `${AU}/mixer`, permission: 'mixing.control' },
  { method: 'PUT', path: MIXER_AUTOMATION_PATH, permission: 'mixing.control' },
  {
    method: 'DELETE',
    path: MIXER_AUTOMATION_PATH,
    permission: 'mixing.control',
  },
  { method: 'POST', path: `${AU}/mixer/preview`, permission: 'mixing.control' },
  { method: 'POST', path: `${AU}/mixer/try`, permission: 'mixing.control' },
  { method: 'DELETE', path: `${AU}/mixer/try`, permission: 'mixing.control' },
]
