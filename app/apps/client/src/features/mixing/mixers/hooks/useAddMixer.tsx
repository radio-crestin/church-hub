import { useNavigate } from '@tanstack/react-router'
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useState,
} from 'react'

import { usePermissions } from '~/provider/permissions-provider'
import { useOpenMixer } from './useOpenMixer'
import { AddMixerWindow } from '../settings/add/AddMixerWindow'

const AddMixerContext = createContext<(() => void) | null>(null)

/** Keeps the Add window over Mixing (inside OpenMixerProvider), so adding a mixer never leaves it. */
export function AddMixerProvider({ children }: { children: ReactNode }) {
  const canSetup = usePermissions().hasPermission('mixing.setup')
  const [isAdding, setIsAdding] = useState(false)
  const { open: openMixer } = useOpenMixer()
  const open = useCallback(() => setIsAdding(true), [])
  return (
    <AddMixerContext.Provider value={open}>
      {children}
      {isAdding && canSetup && (
        <AddMixerWindow
          onClose={() => setIsAdding(false)}
          onVirtualMade={(id) => {
            setIsAdding(false)
            openMixer({ kind: 'virtual', id })
          }}
        />
      )}
    </AddMixerContext.Provider>
  )
}

/** Opens the Add window: over the page where it has one (AddMixerProvider), else in Settings › Mixing › Devices. Every "Add mixer" goes through here. */
export function useAddMixer(): () => void {
  const openHere = useContext(AddMixerContext)
  const navigate = useNavigate()
  const openInSettings = useCallback(
    () =>
      void navigate({ to: '/settings/mixing/devices', search: { add: true } }),
    [navigate],
  )
  return openHere ?? openInSettings
}
