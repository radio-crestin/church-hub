import { WEB_APP_API_ORIGIN } from '~/config'
import { setAppRuntime } from '~/features/app-runtime/service/appRuntime'
import { keepTunnelOpen } from '~/features/direct-link/service/keepTunnelOpen'
import { openComputerTunnel } from '~/features/direct-link/service/openComputerTunnel'
import {
  type PairingCode,
  parsePairingUrl,
} from '~/features/direct-link/service/pairingUrl'
import { readLinkNow } from '~/features/direct-link/service/readLinkNow'
import { type Tunnel, waitBeforeRetry } from '~/features/remote-access'
import {
  setLoadingError,
  updateLoadingMessage,
} from '~/features/startup/loadingScreen'
import { startupText } from '~/features/startup/startupText'
import { onUserTokenStored } from '~/service/api-url/userToken'
import { setAppBasepath } from '~/utils/appBasepath'
import { createLogger } from '~/utils/logger'
import {
  computerBase,
  computerId,
  computerOfPage,
  type PairedComputer,
  savePairedComputer,
} from './pairedComputer'
import { loadApp, runApp } from './runApp'

const logger = createLogger('public-app')
const RETRY_MS = 5000

/** Keeps the code's computer and moves to its address, the code out of it. */
function keep({ token, link, relay }: PairingCode): PairedComputer | null {
  if (!link) return null
  const computer = { id: computerId(link.fingerprint), token, link, relay }
  savePairedComputer(computer)
  window.history.replaceState(null, '', computerBase(computer.id))
  return computer
}

/** Says why this address opens nothing: its code is cut, or was never scanned here. */
function showNotPaired(): void {
  setLoadingError(
    startupText('codeUnknown'),
    startupText('codeUnknownHint'),
    { label: startupText('retry'), onClick: () => window.location.reload() },
    undefined,
    false,
  )
}

/** Waits until the computer answers, saying so meanwhile. */
async function reach(computer: PairedComputer): Promise<Tunnel> {
  for (;;) {
    updateLoadingMessage(startupText('reachingChurchPc'))
    try {
      return await openComputerTunnel(computer)
    } catch (error) {
      logger.info('The church computer is not there', error)
    }
    await new Promise<void>((resolve) => {
      setLoadingError(
        startupText('pcUnreachable'),
        startupText('pairedUnreachableHint'),
        { label: startupText('retry'), onClick: resolve },
        undefined,
        false,
      )
      void waitBeforeRetry(RETRY_MS).then(resolve)
    })
  }
}

/** The computer's network addresses now, for a day with no internet. */
async function rememberLink(computer: PairedComputer, tunnel: Tunnel) {
  const { token } = computer
  if (!token) return
  const { link } = await readLinkNow(tunnel, token)
  // Only ever the computer this browser paired with.
  if (!link || link.fingerprint !== computer.link?.fingerprint) return
  savePairedComputer({ ...(computerOfPage() ?? computer), link })
}

/**
 * The app on a church computer this browser was paired with by its code
 * (Settings › Phones there): the hub's page, encrypted end to end to the
 * computer, on its network or from anywhere, and with no internet once it
 * was opened (docs/direct-link.md).
 */
export async function startPairedComputer(): Promise<void> {
  const code = parsePairingUrl(window.location.href)
  const computer = code ? keep(code) : computerOfPage()
  if (!computer) return showNotPaired()
  setAppBasepath(computerBase(computer.id))
  const app = loadApp()
  const tunnel = await reach(computer)
  setAppRuntime('churchPc')
  // Signing out here, or in as someone else, holds the next time it opens.
  onUserTokenStored((token) =>
    savePairedComputer({ ...(computerOfPage() ?? computer), token }),
  )
  await runApp(app, tunnel, computer.token ?? undefined, (first) =>
    keepTunnelOpen(first, WEB_APP_API_ORIGIN, () =>
      // Read again: its network addresses may be newer by then.
      openComputerTunnel(computerOfPage() ?? computer),
    ),
  )
  rememberLink(computer, tunnel).catch((error) =>
    logger.info('The church computer gave no direct way', error),
  )
}
