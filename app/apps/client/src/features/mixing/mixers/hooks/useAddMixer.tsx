import { useNavigate } from '@tanstack/react-router'
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useState,
} from 'react'

import { usePermissions } from '~/provider/permissions-provider'
import { AddMixerWindow } from '../settings/add/AddMixerWindow'
import { useOpenVirtualMixer } from '../virtual/hooks/useOpenVirtualMixer'

const AddMixerContext = createContext<(() => void) | null>(null)

/** Keeps the Add window over the page it wraps, so adding a mixer never leaves it. */
export function AddMixerProvider({ children }: { children: ReactNode }) {
  const canSetup = usePermissions().hasPermission('mixing.setup')
  const [isAdding, setIsAdding] = useState(false)
  const openVirtual = useOpenVirtualMixer()
  const open = useCallback(() => setIsAdding(true), [])
  return (
    <AddMixerContext.Provider value={open}>
      {children}
      {isAdding && canSetup && (
        <AddMixerWindow
          onClose={() => setIsAdding(false)}
          onVirtualMade={(id) => {
            setIsAdding(false)
            openVirtual(id)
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
