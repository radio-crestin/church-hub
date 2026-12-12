import { Cable } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { Button } from '~/ui/button/Button'
import { Input } from '~/ui/input'
import { ConfirmModal } from '~/ui/modal'
import { ObsRelaySetupRow } from './ObsRelaySetupRow'
import { SaveError } from './SaveError'
import { useStreamSourceConfig } from '../../hooks'
import type { StreamSourceConfig } from '../../types'
import { CopyValue } from '../settings-page/CopyValue'
import { SettingField } from '../settings-page/SettingField'

interface RelaySourceSectionProps {
  config: StreamSourceConfig
  locked: boolean
}

/**
 * "OBS → Church Hub": the server and key OBS streams to, to copy by hand or
 * have Church Hub set in OBS.
 */
export function RelaySourceSection({
  config,
  locked,
}: RelaySourceSectionProps) {
  const { t } = useTranslation('livestream')
  const { update, updateError, renewKey, isRenewingKey } =
    useStreamSourceConfig()
  const [port, setPort] = useState(String(config.ingestPort))
  const [askNewKey, setAskNewKey] = useState(false)
  useEffect(() => setPort(String(config.ingestPort)), [config.ingestPort])

  const savePort = () => {
    const value = Number.parseInt(port, 10)
    if (value !== config.ingestPort) update({ ingestPort: value })
  }

  return (
    <SettingsSection
      title={t('sourceSettings.relay.title')}
      description={t('sourceSettings.relay.description')}
      icon={Cable}
      testId="stream-source-relay-settings"
    >
      <ObsRelaySetupRow locked={locked} />
      <SettingField
        label={t('sourceSettings.relay.port')}
        description={t('sourceSettings.relay.portHint')}
      >
        {(id) => (
          <Input
            id={id}
            type="number"
            inputMode="numeric"
            value={port}
            disabled={locked}
            onChange={(e) => setPort(e.target.value)}
            onBlur={savePort}
            className="max-w-32"
            data-testid="ingest-port"
          />
        )}
      </SettingField>
      <SaveError error={updateError} />
      <SettingField label={t('sourceSettings.relay.serverLocal')}>
        {() => (
          <CopyValue value={config.ingest.local} testId="ingest-server-local" />
        )}
      </SettingField>
      {config.ingest.lan && (
        <SettingField label={t('sourceSettings.relay.serverLan')}>
          {() => (
            <CopyValue
              value={config.ingest.lan as string}
              testId="ingest-server-lan"
            />
          )}
        </SettingField>
      )}
      {config.ingest.key && (
        <SettingField
          label={t('sourceSettings.relay.key')}
          description={t('sourceSettings.relay.keyframes')}
        >
          {() => (
            <div className="flex flex-wrap items-center gap-2">
              <div className="min-w-0 flex-1">
                <CopyValue
                  value={config.ingest.key as string}
                  testId="ingest-key"
                />
              </div>
              <Button
                variant="ghost"
                size="sm"
                disabled={locked || isRenewingKey}
                onClick={() => setAskNewKey(true)}
              >
                {t('sourceSettings.relay.newKey')}
              </Button>
            </div>
          )}
        </SettingField>
      )}
      <ConfirmModal
        isOpen={askNewKey}
        title={t('sourceSettings.relay.newKeyConfirm.title')}
        message={t('sourceSettings.relay.newKeyConfirm.message')}
        confirmLabel={t('sourceSettings.relay.newKeyConfirm.confirm')}
        cancelLabel={t('sourceSettings.cancel')}
        onConfirm={() => {
          renewKey()
          setAskNewKey(false)
        }}
        onCancel={() => setAskNewKey(false)}
      />
    </SettingsSection>
  )
}
