import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
} from 'react'

import { useMixers } from './useMixers'
import { usePersistedStore } from '../../hooks/usePersistedStore'
import type { MixingView } from '../../types'
import { openMixerSetting } from '../../utils/mixingSettings'
import type { Mixer } from '../types'

interface OpenMixer {
  /** The mixer Mixing shows now: a virtual one, or else the chosen console; null with none. */
  mixer: Mixer | null
  /** Shows a mixer. Only what is on screen changes: nothing is connected, written or played differently. */
  open: (mixer: Pick<Mixer, 'kind' | 'id'>) => void
}

const OpenMixerContext = createContext<OpenMixer | null>(null)

interface OpenMixerProviderProps {
  view: MixingView
  /** The virtual mixer the page's address names (`?mixer=virtual`). */
  addressed: string | undefined
  /** Opens the Mixer view on a virtual mixer, or on the console (null). */
  onShow: (mixerId: string | null) => void
  children: ReactNode
}

/**
 * Which mixer Mixing shows, apart from which console is connected. The
 * address names a virtual one; without it, the Mixer view opens the one last
 * shown on this device. Every other view is the console's.
 */
export function OpenMixerProvider({
  view,
  addressed,
  onShow,
  children,
}: OpenMixerProviderProps) {
  const { data: mixers } = useMixers()
  const [last, setLast] = usePersistedStore(openMixerSetting)

  useEffect(() => {
    if (addressed) setLast(addressed)
  }, [addressed, setLast])

  const virtualId = view === 'mixer' ? (addressed ?? last) : null
  const mixer =
    mixers?.find((m) => m.kind === 'virtual' && m.id === virtualId) ??
    mixers?.find((m) => m.active) ??
    null
  const value = useMemo<OpenMixer>(
    () => ({
      mixer,
      open: ({ kind, id }) => {
        const next = kind === 'virtual' ? id : null
        setLast(next)
        // The other views already show the console.
        if (next !== null || view === 'mixer') onShow(next)
      },
    }),
    [mixer, onShow, setLast, view],
  )

  return (
    <OpenMixerContext.Provider value={value}>
      {children}
    </OpenMixerContext.Provider>
  )
}

export function useOpenMixer(): OpenMixer {
  const value = useContext(OpenMixerContext)
  if (!value) throw new Error('useOpenMixer needs an OpenMixerProvider')
  return value
}
