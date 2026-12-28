import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { Input } from '~/ui/input'
import { InputPicker } from './InputPicker'
import { HostFxDialog } from '../../../hostfx/components/HostFxDialog'
import { useMixers } from '../../hooks/useMixers'
import { useCreateVirtualMixer } from '../hooks/useCreateVirtualMixer'
import { useMixerInputs } from '../hooks/useMixerInputs'
import type { InputSelection } from '../types'
import { chosenInputs } from '../utils/chosenInputs'

/** As long as a mixer's name may be (the server's limit). */
const MAX_NAME = 80

interface NewVirtualMixerDialogProps {
  onClose: () => void
  /** The mixer that was made: to open its desk. */
  onCreated: (id: string) => void
}

/**
 * The one way to make a virtual mixer in the app: its name and the sounds that go in, chosen by their moving bars.
 * Opened from the mixer's list, from Mixing with no console, and from Settings.
 */
export function NewVirtualMixerDialog({
  onClose,
  onCreated,
}: NewVirtualMixerDialogProps) {
  const { t } = useTranslation('mixing')
  const { data: mixers = [] } = useMixers()
  const found = useMixerInputs()
  const create = useCreateVirtualMixer(onCreated)
  const [selection, setSelection] = useState<InputSelection>({})
  const [typed, setTyped] = useState<string | null>(null)
  const virtuals = mixers.filter((mixer) => mixer.kind === 'virtual').length
  const name = typed ?? t('virtual.new.defaultName', { number: virtuals + 1 })
  const console = mixers.find((mixer) => mixer.active)?.name

  return (
    <HostFxDialog
      title={t('virtual.new.title')}
      onClose={onClose}
      testId="new-virtual-mixer"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('virtual.cancel')}
          </Button>
          <Button
            type="submit"
            form="new-virtual-mixer-form"
            disabled={create.isPending || !name.trim()}
            data-testid="new-virtual-mixer-create"
          >
            {t(
              create.isPending ? 'virtual.new.creating' : 'virtual.new.create',
            )}
          </Button>
        </>
      }
    >
      <form
        id="new-virtual-mixer-form"
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          create.mutate({
            name,
            inputs: chosenInputs(selection, found.inputs ?? []),
          })
        }}
      >
        <label className="flex flex-col gap-1.5">
          <span className="text-sm text-fg-label">{t('virtual.name')}</span>
          <Input
            value={name}
            maxLength={MAX_NAME}
            onChange={(event) => setTyped(event.target.value)}
            onFocus={(event) => event.target.select()}
            data-testid="new-virtual-mixer-name"
            className="touch:h-11"
          />
        </label>
        <InputPicker
          found={found}
          selection={selection}
          onChange={setSelection}
        />
        <p className="text-sm text-fg-hint">
          {console
            ? t('virtual.new.nothingChanges', { name: console })
            : t('virtual.new.nothingChangesObs')}
        </p>
      </form>
    </HostFxDialog>
  )
}
