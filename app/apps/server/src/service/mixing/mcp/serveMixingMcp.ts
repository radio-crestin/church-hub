import { createMcpHandler } from '@modelcontextprotocol/server'

import { createMixingMcpServer } from './createMixingMcpServer'
import type { ToolCaller } from './types'
import type { Permission } from '../../users'
import { mixingLogger } from '../logger'

interface McpPrincipal {
  caller: ToolCaller
  permissions: readonly Permission[]
}

/**
 * Stateless streamable HTTP: each request is served by a fresh server for
 * its caller (2025-era clients and 2026-07-28 ones alike), so nothing is
 * kept between requests and a permission taken away applies at once.
 */
const handler = createMcpHandler(
  ({ authInfo }) => {
    const principal = authInfo?.extra?.principal as McpPrincipal | undefined
    if (!principal) throw new Error('An MCP request without its caller')
    return createMixingMcpServer(principal.caller, principal.permissions)
  },
  {
    onerror: (error) =>
      mixingLogger.warn('An MCP request was refused', { error: error.message }),
  },
)

/** Answers one request to /api/mixing/mcp for an authenticated caller. */
export function serveMixingMcp(
  req: Request,
  principal: McpPrincipal,
): Promise<Response> {
  return handler.fetch(req, {
    authInfo: {
      token: 'church-hub',
      clientId: principal.caller.agent ?? 'church-hub',
      scopes: [...principal.permissions],
      extra: { principal },
    },
  })
}
