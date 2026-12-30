import { fileURLToPath } from 'node:url'

import { mock } from 'bun:test'

/**
 * Loaded into a spec's server (`bun --preload`, ExtraServer's `preload`),
 * never part of the app: a slow Windows PC, whose PowerShell reads the
 * firewall's rules for SLOW_FIREWALL_MS before it says they block Church Hub.
 */
const slowMs = Number(process.env.SLOW_FIREWALL_MS)
if (!slowMs) throw new Error('slow-firewall.preload needs SLOW_FIREWALL_MS')

const service = '../../../server/src/service/lan-access'
const { isLanAccessOn } = await import(`${service}/lanAccessState`)
const lanAccessStatusFile = fileURLToPath(
  new URL(`${service}/lanAccessStatus.ts`, import.meta.url),
)

mock.module(lanAccessStatusFile, () => ({
  lanAccessStatus: async () => {
    const on = isLanAccessOn()
    if (on) await Bun.sleep(slowMs)
    return { on, blocked: on, platform: 'win32' }
  },
}))
