import type { RoutePermission } from '../middleware/route-permissions'

const TERMINAL = /^\/api\/mixing\/terminals\/t[a-z0-9]+$/

/**
 * Who may use the terminals: seeing them and watching one read-only needs
 * `mixing.terminals_watch`; starting, typing, restarting, closing and opening
 * a path `mixing.terminals_run`. Neither ends in `.view`, so no cookie-less
 * window gets them, and the agent token holds neither.
 */
export const MIXING_TERMINAL_PERMISSIONS: RoutePermission[] = [
  {
    method: 'GET',
    path: '/api/mixing/terminals',
    permission: ['mixing.terminals_watch', 'mixing.terminals_run'],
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
  { method: 'DELETE', path: TERMINAL, permission: 'mixing.terminals_run' },
]
