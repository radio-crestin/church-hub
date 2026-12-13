import { obsConnection } from '../../obs/websocket-client'

/** OBS → Church Hub needs OBS 28+: SRT with a passphrase in every build. */
const MIN_OBS_MAJOR = 28

export class ObsTooOldError extends Error {
  constructor(version: string) {
    super(
      `Church Hub needs OBS ${MIN_OBS_MAJOR} or newer; this OBS is ${version}`,
    )
  }
}

/** The connected OBS's version, and whether it can stream to Church Hub. */
export async function obsVersion(): Promise<{
  version: string
  supported: boolean
}> {
  const version = await obsConnection.getObsVersion()
  return {
    version,
    supported: Number.parseInt(version, 10) >= MIN_OBS_MAJOR,
  }
}

/** Throws ObsTooOldError for an OBS older than 28. */
export async function requireSupportedObs(): Promise<void> {
  const { version, supported } = await obsVersion()
  if (!supported) throw new ObsTooOldError(version)
}
