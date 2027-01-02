import { WEB_APP_API_ORIGIN } from '~/config'
import { setAppRuntime } from '~/features/app-runtime/service/appRuntime'
import { connectBehindApp } from '~/features/app-runtime/service/connectBehindApp'
import { askToPair } from '~/features/direct-link/service/askToPair'
import { keepTunnelOpen } from '~/features/direct-link/service/keepTunnelOpen'
import { openComputerTunnel } from '~/features/direct-link/service/openComputerTunnel'
import {
  type PairingCode,
  parsePairingUrl,
} from '~/features/direct-link/service/pairingUrl'
import { readLinkNow } from '~/features/direct-link/service/readLinkNow'
import {
  requireReady,
  type Tunnel,
  waitBeforeRetry,
} from '~/features/remote-access'
import {
  hideLoadingScreen,
  setLoadingError,
  updateLoadingMessage,
} from '~/features/startup/loadingScreen'
import { startupText } from '~/features/startup/startupText'
import { recallUser } from '~/provider/rememberedUser'
import {
  onUserTokenStored,
  setStoredUserToken,
} from '~/service/api-url/userToken'
import { setAppBasepath } from '~/utils/appBasepath'
import { createLogger } from '~/utils/logger'
import { keepEveryPage } from './keepEveryPage'
import {
  computerBase,
  computerId,
  computerOfPage,
  listPairedComputers,
  type PairedComputer,
  savePairedComputer,
} from './pairedComputer'
import { loadApp, showLoadedApp } from './runApp'

const logger = createLogger('public-app')
const RETRY_MS = 5000

/** The computer a code names, or null where the code says no way to it. */
const computerOfCode = ({ token, link, relay }: PairingCode) =>
  link && { id: computerId(link.fingerprint), token, link, relay }

/**
 * Keeps the code's computer and moves to its address, the code out of it.
 * One this browser never connected to, or another person's account there, is
 * asked about first (askToPair).
 */
async function keep(computer: PairedComputer): Promise<void> {
  const known = listPairedComputers().find(({ id }) => id === computer.id)
  if (known?.token !== computer.token) {
    await new Promise<void>((resolve) =>
      askToPair({
        onYes: resolve,
        onNo: () => window.location.replace(import.meta.env.BASE_URL),
      }),
    )
  }
  savePairedComputer(computer)
  window.history.replaceState(null, '', computerBase(computer.id))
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
  const computer = code ? computerOfCode(code) : computerOfPage()
  if (!computer) return showNotPaired()
  setAppBasepath(computerBase(computer.id))
  const app = loadApp()
  if (code) await keep(computer)
  setAppRuntime('churchPc')
  // Signing out here, or in as someone else, holds the next time it opens.
  onUserTokenStored((token) =>
    savePairedComputer({ ...(computerOfPage() ?? computer), token }),
  )
  // Read again each time: its network addresses may be newer by then.
  const open = () => openComputerTunnel(computerOfPage() ?? computer)
  const use = (tunnel: Tunnel) => {
    keepTunnelOpen(tunnel, WEB_APP_API_ORIGIN, open)
    rememberLink(computer, tunnel).catch((error) =>
      logger.info('The church computer gave no direct way', error),
    )
  }
  if (computer.token) setStoredUserToken(computer.token)
  if (!code && recallUser()) {
    // Opened here before: the computer is reached behind the app.
    void connectBehindApp({
      apiOrigin: WEB_APP_API_ORIGIN,
      connect: async () => {
        const tunnel = await open()
        await requireReady(tunnel, WEB_APP_API_ORIGIN)
        return tunnel
      },
      use,
    })
    await showLoadedApp(app)
    hideLoadingScreen({ atOnce: true })
  } else {
    use(await reach(computer))
    await showLoadedApp(app)
  }
  void keepEveryPage((await app).router)
}
