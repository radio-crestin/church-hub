import { useMutation } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { Input } from '~/ui/input'
import { Label } from '~/ui/label'
import { NativeSelect } from '~/ui/select'
import { parseTypedAddress } from './parseTypedAddress'
import { useSavedConsoles } from '../../../hooks/useSavedConsoles'
import type { NewMixer } from '../../../service/addSavedConsole'
import { discoverConsoles } from '../../../service/discoverConsoles'
import type { ConsoleKind } from '../../../types'

interface AddByAddressProps {
  isAdding: boolean
  onAdd: (mixer: NewMixer) => void
}

/**
 * Adds the mixer at an address typed in. It is asked what it is first; when
 * it doesn't answer (it is off), the person says which one it is. One in the
 * list already is named instead, and leaving before the answer adds nothing.
 */
export function AddByAddress({ isAdding, onAdd }: AddByAddressProps) {
  const { t } = useTranslation('mixing')
  const [typed, setTyped] = useState('')
  const [kind, setKind] = useState<Exclude<ConsoleKind, 'practice'>>('x32')
  const address = parseTypedAddress(typed)
  const known = useSavedConsoles().data?.consoles.find(
    ({ host, port }) =>
      host === address.host && (address.port ?? port) === port,
  )
  const ask = useMutation({ mutationFn: discoverConsoles })
  const isSilent = ask.isError || ask.data?.length === 0
  const isBusy = ask.isPending || isAdding

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!address.host || known || isBusy) return
    if (isSilent) return onAdd({ kind, ...address })
    // With the call, not the hook: it is dropped once the window is closed.
    ask.mutate(address, {
      onSuccess: ([mixer]) => {
        if (!mixer) return
        onAdd({
          kind: mixer.kind,
          host: mixer.host,
          port: mixer.port,
          name: mixer.name || mixer.model,
        })
      },
    })
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="add-mixer-address">{t('mixersPage.address')}</Label>
        <Input
          id="add-mixer-address"
          value={typed}
          autoFocus
          autoComplete="off"
          inputMode="url"
          placeholder="192.168.1.50"
          aria-describedby="add-mixer-address-hint"
          onChange={(event) => {
            setTyped(event.target.value)
            ask.reset()
          }}
        />
        <p id="add-mixer-address-hint" className="text-xs text-fg-hint">
          {t('mixersPage.addressHint')}
        </p>
      </div>
      {known && (
        <p
          role="status"
          className="text-sm text-fg-body"
          data-testid="add-mixer-known"
        >
          {t('mixersPage.knownAddress', { name: known.name })}
        </p>
      )}
      {isSilent && (
        <div className="flex flex-col gap-3" data-testid="add-mixer-silent">
          <p role="status" className="text-sm text-warning">
            {t('mixersPage.silent')}
          </p>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="add-mixer-kind">{t('mixersPage.kind')}</Label>
            <NativeSelect
              id="add-mixer-kind"
              value={kind}
              onChange={setKind}
              options={[
                { value: 'x32', label: t('mixersPage.x32') },
                { value: 'xair', label: t('mixersPage.xair') },
                { value: 'wing', label: t('mixersPage.wing') },
              ]}
            />
          </div>
        </div>
      )}
      <div className="flex justify-end">
        <Button
          type="submit"
          disabled={!address.host || !!known || isBusy}
          data-testid="add-mixer-address-submit"
        >
          {t(
            ask.isPending
              ? 'mixersPage.asking'
              : isSilent
                ? 'mixersPage.addAnyway'
                : 'mixersPage.add',
          )}
        </Button>
      </div>
    </form>
  )
}
