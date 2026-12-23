import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { Button } from '~/ui/button'
import { Input } from '~/ui/input'
import { Label } from '~/ui/label'
import { NativeSelect } from '~/ui/select'
import { useConsoleConnection } from '../../hooks/useConsoleConnection'

type RealConsoleKind = 'x32' | 'xair'

const DEFAULT_PORT: Record<RealConsoleKind, number> = {
  x32: 10023,
  xair: 10024,
}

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

  const submit = (event: FormEvent) => {
    event.preventDefault()
    connect.mutate({
      kind,
      host: host.trim(),
      port: port ? Number(port) : DEFAULT_PORT[kind],
    })
  }

  return (
    <SettingsSection
      testId="mixing-connect-address"
      title={t('setup.address.title')}
      description={t('setup.address.description')}
    >
      <div className="@container">
        <form
          onSubmit={submit}
          className="grid gap-3 @md:grid-cols-[1fr_1fr_7rem] @2xl:grid-cols-[minmax(0,16rem)_minmax(0,16rem)_7rem_auto] @2xl:items-end @2xl:justify-start"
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
              onChange={(event) =>
                setPort(event.target.value.replace(/\D/g, ''))
              }
            />
          </div>
          <div className="@md:col-span-3 @2xl:col-span-1">
            <Button
              type="submit"
              disabled={!canSetup || !host.trim() || connect.isPending}
            >
              {t('setup.connect')}
            </Button>
          </div>
        </form>
      </div>
    </SettingsSection>
  )
}
