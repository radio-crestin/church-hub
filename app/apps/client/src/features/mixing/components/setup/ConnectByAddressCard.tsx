import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { Input } from '~/ui/input'
import { Label } from '~/ui/label'
import { NativeSelect } from '~/ui/select'
import { SetupCard } from './SetupCard'
import { useConsoleConnection } from '../../hooks/useConsoleConnection'

type RealConsoleKind = 'x32' | 'xair'

const DEFAULT_PORT: Record<RealConsoleKind, number> = {
  x32: 10023,
  xair: 10024,
}

const HOST_HINT_ID = 'mixing-host-hint'

interface ConnectByAddressCardProps {
  canSetup: boolean
}

/** Connects to a mixer at an address typed in, when searching doesn't find it. */
export function ConnectByAddressCard({ canSetup }: ConnectByAddressCardProps) {
  const { t } = useTranslation('mixing')
  const { connect } = useConsoleConnection()
  const [kind, setKind] = useState<RealConsoleKind>('x32')
  const [host, setHost] = useState('')
  const [port, setPort] = useState('')
  const isHostMissing = !host.trim()
  const showHostHint = canSetup && isHostMissing

  const submit = (event: FormEvent) => {
    event.preventDefault()
    connect.mutate({
      kind,
      host: host.trim(),
      port: port ? Number(port) : DEFAULT_PORT[kind],
    })
  }

  return (
    <SetupCard
      testId="mixing-connect-address"
      title={t('setup.address.title')}
      description={t('setup.address.description')}
    >
      <form
        onSubmit={submit}
        className="grid gap-3 sm:grid-cols-[1fr_1fr_7rem]"
      >
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="mixing-kind">{t('setup.address.kind')}</Label>
          <NativeSelect
            id="mixing-kind"
            value={kind}
            disabled={!canSetup}
            onChange={setKind}
            options={[
              { value: 'x32', label: t('setup.address.x32') },
              { value: 'xair', label: t('setup.address.xair') },
            ]}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="mixing-host">{t('setup.address.host')}</Label>
          <Input
            id="mixing-host"
            value={host}
            required
            disabled={!canSetup}
            inputMode="decimal"
            placeholder="192.168.1.50"
            onChange={(event) => setHost(event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="mixing-port">{t('setup.address.port')}</Label>
          <Input
            id="mixing-port"
            value={port}
            disabled={!canSetup}
            inputMode="numeric"
            placeholder={String(DEFAULT_PORT[kind])}
            onChange={(event) => setPort(event.target.value.replace(/\D/g, ''))}
          />
        </div>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
          <Button
            type="submit"
            size="sm"
            disabled={!canSetup || isHostMissing || connect.isPending}
            aria-describedby={showHostHint ? HOST_HINT_ID : undefined}
          >
            {t('setup.connect')}
          </Button>
          {showHostHint && (
            <p id={HOST_HINT_ID} className="text-xs text-fg-hint">
              {t('setup.address.needsHost')}
            </p>
          )}
        </div>
      </form>
    </SetupCard>
  )
}
