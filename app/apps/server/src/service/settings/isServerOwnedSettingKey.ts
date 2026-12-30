import { isServerSecretKey } from './isServerSecretKey'

/**
 * Settings rows the server keeps for itself: nobody sets them by hand. The
 * church's screen links (T-214): only their hashes, managed by
 * /api/screen-links. Mixing's administrator-only choices: whether agents may
 * install Python (`mixing_analysis`) and what agents started here may do
 * without asking (`mixing_agent_permissions`) and how long they think
 * (`mixing_agent_thinking`), whether other devices reach the
 * terminals (`mixing_terminals`), whether and where clips of sound go to be
 * heard (`mixing_hearing`), and whether effects may be plug-ins
 * (`mixing_hostfx`), each changed through its own route, which checks for an
 * administrator. What is paused or switched off in Automations:
 * /api/automations checks each one's own permission. The web pages shown
 * before (`web_pages_used`): an address can hold a key, so only who may
 * present reads them, through /api/web-pages.
 */
const SERVER_STATE_KEYS = new Set([
  'screen_links',
  'mixing_analysis',
  'mixing_agent_permissions',
  'mixing_agent_thinking',
  'mixing_terminals',
  'mixing_hearing',
  'mixing_hostfx',
  'automations_paused',
  'automations_off',
  'web_pages_used',
])

/**
 * Whether the settings API leaves a key alone (never reads, lists, writes
 * or deletes it): a server secret (isServerSecretKey), or state the server
 * keeps itself.
 */
export const isServerOwnedSettingKey = (key: string) =>
  isServerSecretKey(key) || SERVER_STATE_KEYS.has(key)
