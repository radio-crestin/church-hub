import { getLibraryServiceUrl } from './getLibraryServiceUrl'
import { CURATED_SOURCE_ID } from './types'
import {
  serviceError,
  syncServiceRequest,
} from '../sync/cloud/syncServiceRequest'

/**
 * Calls the curated library's routes on the sync service
 * (/sync/libraries/church-hub…). Throws the service's refusal
 * (`Sync service <status> <code>: …`).
 */
export async function libraryRequest<T>(
  method: 'POST',
  path: string,
  body: unknown,
): Promise<T> {
  const response = await syncServiceRequest<T>(
    { serviceUrl: await getLibraryServiceUrl() },
    method,
    `/libraries/${CURATED_SOURCE_ID}${path}`,
    body,
  )
  if (response.status >= 400) throw serviceError(response)
  return response.body
}
