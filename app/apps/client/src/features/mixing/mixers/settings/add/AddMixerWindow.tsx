import { Cpu, FlaskConical, Keyboard, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { BackButton, HeaderIconButton } from '~/ui/button'
import { useToast } from '~/ui/toast'
import { AddByAddress } from './AddByAddress'
import { AddWayRow } from './AddWayRow'
import { addMixerToList } from './addMixerToList'
import { FoundMixers } from './FoundMixers'
import { useMixingMutation } from '../../../hooks/useMixingMutation'
import { useSavedConsoleActions } from '../../../hooks/useSavedConsoleActions'
import { NewVirtualMixerDialog } from '../../virtual/components/NewVirtualMixerDialog'

interface AddMixerWindowProps {
  onClose: () => void
  /** A virtual mixer was made here, by its id: what opens next. */
  onVirtualMade: (id: string) => void
}

/**
 * Adds a mixer: it searches the network by itself while it is open, takes an
 * address typed in, or makes a demo or a virtual mixer.
 */
export function AddMixerWindow({
  onClose,
  onVirtualMade,
}: AddMixerWindowProps) {
  const { t } = useTranslation('mixing')
  const { showToast } = useToast()
  const dialog = useRef<HTMLDialogElement>(null)
  const [byAddress, setByAddress] = useState(false)
  const [isMakingVirtual, setIsMakingVirtual] = useState(false)
  const add = useMixingMutation(addMixerToList, 'consoles')
  const { connect } = useSavedConsoleActions()

  useEffect(() => dialog.current?.showModal(), [])

  const save = (mixer: Parameters<typeof addMixerToList>[0]) =>
    add.mutate(mixer, {
      onSuccess: ({ saved, connects }) => {
        showToast(
          t(connects ? 'mixersPage.addedInUse' : 'mixersPage.added', {
            name: saved.name,
          }),
          'success',
        )
        // Connecting takes seconds: the list shows it, the window doesn't wait.
        if (connects) connect.mutate(saved.id)
        onClose()
      },
    })

  if (isMakingVirtual)
    return <NewVirtualMixerDialog onClose={onClose} onCreated={onVirtualMade} />

  return (
    <dialog
      ref={dialog}
      data-testid="add-mixer-window"
      aria-labelledby="add-mixer-title"
      className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-xl border border-line bg-panel p-0 shadow-popover backdrop:bg-black/50"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
    >
      <div className="flex flex-col gap-4 p-5">
        <div className="flex items-center gap-2">
          {byAddress && (
            <BackButton
              destination={t('mixersPage.addTitle')}
              onClick={() => setByAddress(false)}
              testId="add-mixer-back"
            />
          )}
          <h2
            id="add-mixer-title"
            className="min-w-0 flex-1 text-base font-semibold text-fg"
          >
            {t(byAddress ? 'mixersPage.byAddress' : 'mixersPage.addTitle')}
          </h2>
          <HeaderIconButton
            label={t('mixersPage.close')}
            onClick={onClose}
            data-testid="add-mixer-close"
          >
            <X strokeWidth={1.5} className="h-4 w-4" />
          </HeaderIconButton>
        </div>
        {byAddress ? (
          <AddByAddress isAdding={add.isPending} onAdd={save} />
        ) : (
          <>
            <FoundMixers isAdding={add.isPending} onAdd={save} />
            <section
              aria-label={t('mixersPage.otherWays')}
              className="flex flex-col gap-1.5"
            >
              <h3 className="text-xs font-medium text-fg-hint">
                {t('mixersPage.otherWays')}
              </h3>
              <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
                <AddWayRow
                  icon={Keyboard}
                  title={t('mixersPage.byAddress')}
                  description={t('mixersPage.byAddressHint')}
                  onClick={() => setByAddress(true)}
                  testId="add-mixer-by-address"
                />
                <AddWayRow
                  icon={Cpu}
                  title={t('mixers.virtual')}
                  description={t('mixersPage.virtualHint')}
                  onClick={() => setIsMakingVirtual(true)}
                  testId="add-mixer-virtual"
                />
                <AddWayRow
                  icon={FlaskConical}
                  title={t('mixersPage.demo')}
                  description={t('mixersPage.demoHint')}
                  disabled={add.isPending}
                  onClick={() =>
                    save({ kind: 'practice', name: t('mixersPage.demo') })
                  }
                  testId="add-mixer-demo"
                />
              </ul>
            </section>
          </>
        )}
      </div>
    </dialog>
  )
}
