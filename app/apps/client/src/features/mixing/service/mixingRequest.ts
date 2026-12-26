import { requestData } from './requestData'

/** Calls /api/mixing/<path> (requestData). */
export const mixingRequest = <T>(
  path: string,
  body?: unknown,
  method: 'PUT' | 'DELETE' | null = null,
  timeoutMs?: number,
): Promise<T> =>
  requestData<T>(`/api/mixing/${path}`, body, method, timeoutMs)
