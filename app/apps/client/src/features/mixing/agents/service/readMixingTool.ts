import { requestData } from '../../service/requestData'

/**
 * Calls a mixing tool that changes nothing in the mix: it reads, measures or
 * fetches a file (callMixingTool for one that changes it). Undo never waits
 * for it. `timeoutMs`: as callMixingTool's.
 */
export const readMixingTool = <T>(
  name: string,
  input: object = {},
  timeoutMs?: number,
): Promise<T> =>
  requestData<T>(`/api/mixing/tools/${name}`, input, null, timeoutMs)
