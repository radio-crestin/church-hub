import { type BackendProcess, startBackendProcess } from './backend-process'

/**
 * The legacy backend's address as it is since it passes its signaling calls
 * on (churchhub-backend/src/legacy-relay): the forwarder at `url`, in front
 * of the relay at `backendUrl`. Its log has a line per call it passed on.
 */
export async function startLegacyRelay(
  url: string,
  backendUrl: string,
): Promise<BackendProcess> {
  const forwarder = startBackendProcess(
    'test/support/serveLegacyRelay.ts',
    { PORT: new URL(url).port, BACKEND_URL: backendUrl },
    { ready: [/\[legacy-relay\] listening/] },
  )
  await forwarder.ready
  return forwarder
}
