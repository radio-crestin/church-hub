/**
 * `routes/mixing-agents.ts` and `openapi/paths/mixing-agents.ts` in the
 * browser build: AI agents mix the PC's console (MCP, playbooks, pages,
 * Python), so `/api/mixing` is the PC's alone (pcOnlyRoutes.ts) and the
 * tools stay out of the web app, with their know-how texts and the Bun-only
 * page runtime.
 */
export async function handleMixingAgentRoutes(): Promise<Response | null> {
  return null
}

export const mixingAgentsPaths = {}

export async function describeMixingTools(): Promise<Record<string, object>> {
  return {}
}
