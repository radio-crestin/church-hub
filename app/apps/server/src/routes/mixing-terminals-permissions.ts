import type { RoutePermission } from '../middleware/route-permissions'

const TERMINAL = /^\/api\/mixing\/terminals\/t[a-z0-9]+$/

/**
 * Who may reach the terminal routes: seeing them and watching one
 * read-only needs `mixing.terminals_watch`; starting, typing, restarting,
 * closing, switching a session's view, changing how much its agent thinks, answering its question, dropping a file, opening a path and the settings `mixing.terminals_run`. Neither
 * ends in `.view`, so no cookie-less window gets them, and the agent token
 * holds neither. The service checks the rest (access/): only an
 * administrator runs a shell, and from another device only with other
 * devices allowed.
 */
export const MIXING_TERMINAL_PERMISSIONS: RoutePermission[] = [
  {
    method: 'GET',
    path: '/api/mixing/terminals',
    permission: ['mixing.terminals_watch', 'mixing.terminals_run'],
  },
  {
    method: 'PUT',
    path: '/api/mixing/terminals/settings',
    permission: 'mixing.terminals_run',
  },
  {
    method: 'GET',
    path: '/api/mixing/terminals/agents',
    permission: 'mixing.terminals_run',
  },
  {
    method: 'POST',
    path: '/api/mixing/terminals',
    permission: 'mixing.terminals_run',
  },
  {
    method: 'POST',
    path: '/api/mixing/terminals/open-path',
    permission: 'mixing.terminals_run',
  },
  {
    method: 'POST',
    path: /^\/api\/mixing\/terminals\/t[a-z0-9]+\/ticket$/,
    permission: ['mixing.terminals_watch', 'mixing.terminals_run'],
  },
  {
    method: 'POST',
    path: /^\/api\/mixing\/terminals\/t[a-z0-9]+\/restart$/,
    permission: 'mixing.terminals_run',
  },
  {
    method: 'POST',
    path: /^\/api\/mixing\/terminals\/t[a-z0-9]+\/mode$/,
    permission: 'mixing.terminals_run',
  },
  {
    method: 'POST',
    path: /^\/api\/mixing\/terminals\/t[a-z0-9]+\/thinking$/,
    permission: 'mixing.terminals_run',
  },
  {
    method: 'POST',
    path: /^\/api\/mixing\/terminals\/t[a-z0-9]+\/files$/,
    permission: 'mixing.terminals_run',
  },
  {
    method: 'POST',
    path: /^\/api\/mixing\/terminals\/t[a-z0-9]+\/answer$/,
    permission: 'mixing.terminals_run',
  },
  { method: 'DELETE', path: TERMINAL, permission: 'mixing.terminals_run' },
]
