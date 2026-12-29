import { requestData } from '../../service/requestData'

/** Calls a mixing tool that only reads (callMixingTool for one that writes): Undo never waits for it. `timeoutMs`: as callMixingTool's. */
export const readMixingTool = <T>(
  name: string,
  input: object = {},
  timeoutMs?: number,
): Promise<T> =>
  requestData<T>(`/api/mixing/tools/${name}`, input, null, timeoutMs)
