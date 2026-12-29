import { mixingRequest } from '../../service/mixingRequest'

/**
 * Calls a mixing tool through its REST twin (`POST /api/mixing/tools/{name}`):
 * the same function an agent calls over MCP, logged as this person's.
 * One that changes nothing in the mix goes through readMixingTool.
 * `timeoutMs`: for a tool that waits on purpose, longer than the usual 15 s.
 */
export function callMixingTool<T>(
  name: string,
  input: object = {},
  timeoutMs?: number,
): Promise<T> {
  return mixingRequest<T>(`tools/${name}`, input, null, timeoutMs)
}
