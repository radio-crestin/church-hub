import { syncPluginFolders } from './install/syncPluginFolders'
import type { CatalogView } from './types'
import { onAudioEvent } from '../../audio/audioSidecarClient'
import { callEngine } from '../engine/callEngine'

/** How long a scan is waited for: the catalog as it is then (still scanning) comes back. */
export const SCAN_MS = 60_000

/** The engine's `fx.scanDone`, or SCAN_MS. */
function scanDone(): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(finish, SCAN_MS)
    const stop = onAudioEvent((event) => {
      if (event.event === 'fx.scanDone' || event.event === 'process.exited')
        finish()
    })
    function finish() {
      clearTimeout(timer)
      stop()
      resolve()
    }
  })
}

/** Scans the plug-in folders (Church Hub's own and those added, `syncPluginFolders`; `force`: unchanged plug-ins too) and waits for the scan's end event; the catalog then. */
export async function scanPlugins(force: boolean): Promise<CatalogView> {
  await syncPluginFolders()
  const done = scanDone()
  const started = (await callEngine('fx.scanPlugins', {
    force,
  })) as CatalogView
  if (!started.scanning) return started
  await done
  return (await callEngine('fx.plugins', {})) as CatalogView
}
