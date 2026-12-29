import { requestAnswer, requestData } from './requestData'
import { trackOwnWrite } from '../own-writes/trackOwnWrite'

/** Calls /api/mixing/<path> (requestAnswer); anything but a read is one of this page's own writes, which Undo may take back. */
export const mixingRequest = <T>(
  path: string,
  body?: unknown,
  method: 'PUT' | 'DELETE' | null = null,
  timeoutMs?: number,
): Promise<T> => {
  const url = `/api/mixing/${path}`
  return body === undefined && method === null
    ? requestData<T>(url)
    : trackOwnWrite(() => requestAnswer<T>(url, body, method, timeoutMs))
}
