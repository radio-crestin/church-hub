import { useCallback, useEffect, useRef, useState } from 'react'

import { useMixingToolAction } from '~/features/mixing/agents/hooks/useMixingToolAction'
import { callMixingTool } from '~/features/mixing/agents/service/callMixingTool'
import {
  useBroadcast,
  useBroadcastStatus,
} from '~/features/mixing/broadcast/hooks/useBroadcast'
import type {
  BroadcastSaved,
  BroadcastStatus,
} from '~/features/mixing/broadcast/types'
import { useVirtualMixerArg } from '~/features/mixing/mixers/virtual/context/VirtualMixerContext'
import { useMonitorPlayer } from '~/features/mixing/monitor/hooks/useMonitorPlayer'
import { createLogger } from '~/utils/logger'

const logger = createLogger('livestream:hear-mix')

/** Church Hub's broadcast mix among the mixes a device can listen to. */
const MIX = 'broadcast'
/** The mix opens the sound card and loads its effects. */
const START_TIMEOUT_MS = 40_000

/**
 * Church Hub's broadcast mix on this device, before OBS or the stream gets it. Off, it is switched on to be heard,
 * and off again once this device stops listening, unless it goes out by then or OBS is being switched to it. One that
 * would go out at once isn't started (`toHear`). On a virtual mixer's desk it is that one, else the one that plays.
 */
export function useHearMix(switching: boolean) {
  const { mixer } = useVirtualMixerArg()
  const player = useMonitorPlayer()
  const saved = useBroadcast()
  const status = useBroadcastStatus()
  const { mutateAsync: enable, isPending } = useMixingToolAction<
    { enabled: boolean; toHear?: boolean; mixer?: string },
    { status: BroadcastStatus }
  >('broadcast', 'broadcast_enable', { timeoutMs: START_TIMEOUT_MS })
  /** Why the mix didn't start to be heard. */
  const [failed, setFailed] = useState<unknown>(null)
  const startedHere = useRef(false)
  const left = useRef(false)
  const isSwitching = useRef(switching)
  isSwitching.current = switching

  const letGo = useCallback(() => {
    if (!startedHere.current) return
    startedHere.current = false
    if (isSwitching.current) return
    // Read now, not what this page last showed: someone may have sent the mix out meanwhile.
    callMixingTool<BroadcastSaved>('broadcast_get', { mixer })
      .then(({ config }) =>
        config.output.target === 'none'
          ? enable({ enabled: false, mixer })
          : null,
      )
      .catch((error: unknown) =>
        logger.warn('The mix started to be heard did not stop', error),
      )
  }, [enable, mixer])

  const running = status.data?.running === true
  const { listen: play, listening } = player
  const listen = async () => {
    setFailed(null)
    if (!running) {
      try {
        startedHere.current = saved.data?.live.enabled === false
        const { status: now } = await enable({
          enabled: true,
          toHear: true,
          mixer,
        })
        if (!now.running) throw new Error(now.problem ?? 'It did not start')
      } catch (error) {
        logger.warn('The mix could not be started to be heard', error)
        setFailed(error)
        letGo()
        return
      }
    }
    // The page was left while it started: nothing would stop it here.
    if (left.current) return
    play(MIX)
  }

  // Stopped here, ended by the server, or the page left.
  const wasListening = useRef(false)
  useEffect(() => {
    if (wasListening.current && !listening) letGo()
    wasListening.current = listening !== null
  }, [listening, letGo])
  useEffect(() => {
    left.current = false
    return () => {
      left.current = true
      letGo()
    }
  }, [letGo])

  return { player, listen, starting: isPending, failed, running }
}
