import { useCallback, useEffect, useRef, useState } from 'react'

import { isLocalhost } from '~/config'
import { useMixingToolAction } from '~/features/mixing/agents/hooks/useMixingToolAction'
import { callMixingTool } from '~/features/mixing/agents/service/callMixingTool'
import { useBroadcastStatus } from '~/features/mixing/broadcast/hooks/useBroadcast'
import type {
  BroadcastSaved,
  BroadcastStatus,
} from '~/features/mixing/broadcast/types'
import { useVirtualMixerArg } from '~/features/mixing/mixers/virtual/context/VirtualMixerContext'
import { useMonitorPlayer } from '~/features/mixing/monitor/hooks/useMonitorPlayer'
import { MixingRequestError } from '~/features/mixing/service/MixingRequestError'
import { createLogger } from '~/utils/logger'
import type { ObsSound } from './useObsSound'

const logger = createLogger('livestream:hear-mix')

/** Church Hub's broadcast mix among the mixes a device can listen to. */
const MIX = 'broadcast'
/** The mix opens the sound card and loads its effects. */
const START_TIMEOUT_MS = 40_000

/** OBS plays the mix and records what this computer plays: heard here too, it would be in OBS twice. */
async function refuseTwice(mixer?: string) {
  if (!isLocalhost()) return
  const { computerSound } = await callMixingTool<ObsSound>('obs_sound', {
    mixer,
  })
  if (computerSound === null) return
  throw new MixingRequestError(409, `OBS also records ${computerSound}`, {
    text: { key: 'obsSound.heardTwice', params: { name: computerSound } },
  })
}

/**
 * Church Hub's broadcast mix on this device, before OBS or the stream gets it. Off, it is switched on to be heard,
 * and off again once this device stops listening, unless it goes out by then or OBS is being switched to it. One that
 * would go out at once isn't started (`toHear`), nor heard on a computer whose sound OBS records while it plays the
 * mix. On a virtual mixer's desk it is that one, else the one that plays.
 */
export function useHearMix(switching: boolean) {
  const { mixer } = useVirtualMixerArg()
  const player = useMonitorPlayer()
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
  const inObs = running && status.data?.output?.target === 'obs'
  const { listen: play, stop, listening } = player
  const listen = async () => {
    setFailed(null)
    try {
      // Read now, as in letGo: the page can still show it running just after someone switched it off.
      const before = await callMixingTool<BroadcastStatus>('broadcast_status', {
        mixer,
      })
      if (before.running && before.output?.target === 'obs')
        await refuseTwice(mixer)
      if (!before.running) {
        startedHere.current = !before.enabled
        const { status: now } = await enable({
          enabled: true,
          toHear: true,
          mixer,
        })
        if (!now.running) throw new Error(now.problem ?? 'It did not start')
      }
    } catch (error) {
      logger.warn('The mix could not be started to be heard', error)
      setFailed(error)
      letGo()
      return
    }
    // The page was left while it started: nothing would stop it here.
    if (left.current) return
    play(MIX)
  }

  // OBS was given the mix while this computer plays it.
  const isListening = listening !== null
  useEffect(() => {
    if (!inObs || !isListening) return
    refuseTwice(mixer).catch((error: unknown) => {
      stop()
      setFailed(error)
    })
  }, [inObs, isListening, mixer, stop])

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
