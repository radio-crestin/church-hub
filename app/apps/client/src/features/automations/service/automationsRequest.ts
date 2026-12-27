import { requestData } from '~/features/mixing/service/requestData'

/** Calls /api/automations<path> (requestData). */
export const automationsRequest = <T>(
  path: string,
  body?: unknown,
  method: 'PUT' | 'DELETE' | null = null,
): Promise<T> => requestData<T>(`/api/automations${path}`, body, method)
