import { mixingRequest } from '../../service/mixingRequest'

/**
 * Calls a mixing tool through its REST twin (`POST /api/mixing/tools/{name}`):
 * the same function an agent calls over MCP, logged as this person's.
 */
export function callMixingTool<T>(
  name: string,
  input: object = {},
): Promise<T> {
  return mixingRequest<T>(`tools/${name}`, input)
}
