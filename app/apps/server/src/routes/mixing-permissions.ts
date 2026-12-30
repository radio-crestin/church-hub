import type { RoutePermission } from '../middleware/route-permissions'

const MX = '/api/mixing'

/**
 * Who may use each Mixing route: reading the console, its parameters, saved
 * consoles, changes, locks, snapshots, backups and locators, and watching
 * it, needs `mixing.view`; changing its sound, undoing, resuming, taking,
 * restoring, importing and deleting snapshots and backups, and marking
 * locators `mixing.control`; choosing which console to connect
 * (finding, saving, connecting, disconnecting) and the preacher's channel
 * `mixing.setup`.
 */
export const MIXING_PERMISSIONS: RoutePermission[] = [
  { method: 'GET', path: `${MX}/status`, permission: 'mixing.view' },
  { method: 'GET', path: `${MX}/state`, permission: 'mixing.view' },
  { method: 'GET', path: `${MX}/playback`, permission: 'mixing.view' },
  { method: 'GET', path: `${MX}/params`, permission: 'mixing.view' },
  { method: 'GET', path: `${MX}/parameters`, permission: 'mixing.view' },
  { method: 'POST', path: `${MX}/apply`, permission: 'mixing.control' },
  { method: 'GET', path: `${MX}/consoles`, permission: 'mixing.view' },
  { method: 'POST', path: `${MX}/consoles`, permission: 'mixing.setup' },
  {
    method: 'PUT',
    path: /^\/api\/mixing\/consoles\/[\w-]+$/,
    permission: 'mixing.setup',
  },
  {
    method: 'DELETE',
    path: /^\/api\/mixing\/consoles\/[\w-]+$/,
    permission: 'mixing.setup',
  },
  {
    method: 'POST',
    path: /^\/api\/mixing\/consoles\/[\w-]+\/connect$/,
    permission: 'mixing.setup',
  },
  // The console's own snapshot slots: listing reads; saving, renaming and deleting a slot keep the mix as it is, loading
  // one rewrites the console's routing and settings too, so it is setup (CH-323).
  { method: 'GET', path: `${MX}/console-snapshots`, permission: 'mixing.view' },
  {
    method: 'POST',
    path: /^\/api\/mixing\/console-snapshots\/\d+\/(save|rename|scope)$/,
    permission: 'mixing.control',
  },
  {
    method: 'POST',
    path: /^\/api\/mixing\/console-snapshots\/\d+\/load$/,
    permission: 'mixing.setup',
  },
  // Initialising resets the whole console, its routing and setup with it.
  {
    method: 'POST',
    path: `${MX}/console-initialise`,
    permission: 'mixing.setup',
  },
  {
    method: 'DELETE',
    path: /^\/api\/mixing\/console-snapshots\/\d+$/,
    permission: 'mixing.control',
  },
  // The mixer picker: saving and switching a mixer's configuration changes its sound (CH-324).
  { method: 'GET', path: `${MX}/mixers`, permission: 'mixing.view' },
  {
    method: 'POST',
    path: /^\/api\/mixing\/mixers\/[\w-]+\/configurations(\/\d+\/(save|apply))?$/,
    permission: 'mixing.control',
  },
  {
    method: 'PUT',
    path: /^\/api\/mixing\/mixers\/[\w-]+\/configurations\/\d+$/,
    permission: 'mixing.control',
  },
  {
    method: 'DELETE',
    path: /^\/api\/mixing\/mixers\/[\w-]+\/configurations\/\d+$/,
    permission: 'mixing.control',
  },
  { method: 'POST', path: `${MX}/discover`, permission: 'mixing.setup' },
  { method: 'POST', path: `${MX}/connect`, permission: 'mixing.setup' },
  { method: 'POST', path: `${MX}/disconnect`, permission: 'mixing.setup' },
  // Listen solos a strip on the console's phones: it changes the console, so `mixing.control`.
  { method: 'GET', path: `${MX}/listen`, permission: 'mixing.view' },
  { method: 'GET', path: `${MX}/solo-loop`, permission: 'mixing.view' },
  { method: 'POST', path: `${MX}/listen`, permission: 'mixing.control' },
  { method: 'DELETE', path: `${MX}/listen`, permission: 'mixing.control' },
  {
    method: 'POST',
    path: `${MX}/console/clear-solo`,
    permission: 'mixing.control',
  },
  // Listen only listens: routing a mix to USB goes through its tools (mixing.control).
  { method: 'GET', path: `${MX}/monitor`, permission: 'mixing.view' },
  { method: 'GET', path: `${MX}/monitor/stream`, permission: 'mixing.view' },
  { method: 'GET', path: `${MX}/changes`, permission: 'mixing.view' },
  {
    method: 'POST',
    path: /^\/api\/mixing\/changes\/\d+\/undo$/,
    permission: 'mixing.control',
  },
  {
    method: 'POST',
    path: /^\/api\/mixing\/changes\/groups\/[\w-]+\/undo$/,
    permission: 'mixing.control',
  },
  { method: 'GET', path: `${MX}/changes/diff`, permission: 'mixing.view' },
  {
    method: 'POST',
    path: `${MX}/changes/moment`,
    permission: 'mixing.control',
  },
  { method: 'GET', path: `${MX}/scenes`, permission: 'mixing.view' },
  { method: 'POST', path: `${MX}/scenes`, permission: 'mixing.control' },
  {
    method: 'POST',
    path: `${MX}/scenes/import`,
    permission: 'mixing.control',
  },
  {
    method: 'GET',
    path: /^\/api\/mixing\/scenes\/\d+(\/(diff|file))?$/,
    permission: 'mixing.view',
  },
  {
    method: 'PUT',
    path: /^\/api\/mixing\/scenes\/\d+$/,
    permission: 'mixing.control',
  },
  {
    method: 'DELETE',
    path: /^\/api\/mixing\/scenes\/\d+$/,
    permission: 'mixing.control',
  },
  {
    method: 'POST',
    path: /^\/api\/mixing\/scenes\/\d+\/restore$/,
    permission: 'mixing.control',
  },
  {
    method: 'POST',
    path: /^\/api\/mixing\/scenes\/\d+\/undelete$/,
    permission: 'mixing.control',
  },
  {
    method: 'POST',
    path: /^\/api\/mixing\/locators\/\d+\/undelete$/,
    permission: 'mixing.control',
  },
  { method: 'GET', path: `${MX}/locators`, permission: 'mixing.view' },
  { method: 'POST', path: `${MX}/locators`, permission: 'mixing.control' },
  {
    method: 'PUT',
    path: /^\/api\/mixing\/locators\/\d+$/,
    permission: 'mixing.control',
  },
  {
    method: 'DELETE',
    path: /^\/api\/mixing\/locators\/\d+$/,
    permission: 'mixing.control',
  },
  { method: 'GET', path: `${MX}/watch`, permission: 'mixing.view' },
  { method: 'GET', path: `${MX}/routing/users`, permission: 'mixing.view' },
  { method: 'POST', path: `${MX}/watch`, permission: 'mixing.view' },
  { method: 'GET', path: `${MX}/safety`, permission: 'mixing.view' },
  // Meters and the analyser are read-only: watching them needs only `mixing.view`.
  { method: 'POST', path: `${MX}/meters/ticket`, permission: 'mixing.view' },
  { method: 'GET', path: `${MX}/meters`, permission: 'mixing.view' },
  {
    method: 'GET',
    path: `${MX}/meters/streaming`,
    permission: 'mixing.view',
  },
  { method: 'GET', path: `${MX}/levels`, permission: 'mixing.view' },
  { method: 'GET', path: `${MX}/rta`, permission: 'mixing.view' },
  { method: 'POST', path: `${MX}/rta/recording`, permission: 'mixing.view' },
  { method: 'DELETE', path: `${MX}/rta/recording`, permission: 'mixing.view' },
  {
    method: 'GET',
    path: `${MX}/rta/recording/summary`,
    permission: 'mixing.view',
  },
  {
    method: 'GET',
    path: `${MX}/rta/recording/spectrogram`,
    permission: 'mixing.view',
  },
  { method: 'PUT', path: `${MX}/safety`, permission: 'mixing.setup' },
  // A calibration or response file uploaded into a mic profile (CH-291).
  {
    method: 'POST',
    path: /^\/api\/mixing\/equipment\/[^/]+\/(?:calibration|response)$/,
    permission: 'mixing.setup',
  },
  // Test servers only (CHURCH_HUB_TEST_MIXING_HOOKS): 404 elsewhere.
  {
    method: 'GET',
    path: `${MX}/test/agent-write-window`,
    permission: 'mixing.view',
  },
  {
    method: 'POST',
    path: `${MX}/test/apply-tracked`,
    permission: 'mixing.control',
  },
  {
    method: 'POST',
    path: `${MX}/test/hostfx-engine-exit`,
    permission: 'mixing.setup',
  },
  {
    method: 'POST',
    path: `${MX}/test/broadcast-write`,
    permission: 'mixing.control',
  },
  {
    method: 'POST',
    path: `${MX}/test/broadcast-feed-drop`,
    permission: 'mixing.setup',
  },
  {
    method: 'POST',
    path: `${MX}/test/obs-sound-look`,
    permission: 'mixing.setup',
  },
  {
    method: 'POST',
    path: `${MX}/test/measure-routing`,
    permission: 'mixing.control',
  },
  {
    method: 'POST',
    path: `${MX}/test/measure-routing/restore`,
    permission: 'mixing.control',
  },
  {
    method: 'POST',
    path: `${MX}/test/recording-stall`,
    permission: 'mixing.control',
  },
]
