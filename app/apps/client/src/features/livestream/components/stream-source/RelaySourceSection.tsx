import { Cable } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { Button } from '~/ui/button/Button'
import { Input } from '~/ui/input'
import { ConfirmModal } from '~/ui/modal'
import { FieldError } from './FieldError'
import { ObsRelaySetupRow } from './ObsRelaySetupRow'
import { SaveError } from './SaveError'
import { TOUCH_BUTTON } from './touchButton'
import { wholeNumberIn } from './wholeNumberIn'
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
 * have Church Hub set in OBS, and the port it listens on.
 */
export function RelaySourceSection({
  config,
  locked,
}: RelaySourceSectionProps) {
  const { t } = useTranslation('livestream')
  const { update, updateError, renewKey, isRenewingKey } =
    useStreamSourceConfig()
  const [port, setPort] = useState(String(config.ingestPort))
  const [portError, setPortError] = useState<string | null>(null)
  const [askNewKey, setAskNewKey] = useState(false)
  useEffect(() => setPort(String(config.ingestPort)), [config.ingestPort])

  const savePort = () => {
    const value = wholeNumberIn(port, 1024, 65535)
    const saved = String(config.ingestPort)
    setPortError(value === null ? t('sourceSettings.relay.portInvalid') : null)
    if (value === null) setPort(saved)
    else if (value !== config.ingestPort)
      update({ ingestPort: value }, { onError: () => setPort(saved) })
  }

  return (
    <SettingsSection
      title={t('sourceSettings.relay.title')}
      description={t('sourceSettings.relay.description')}
      icon={Cable}
      testId="stream-source-relay-settings"
    >
      <ObsRelaySetupRow locked={locked} />
      <p className="text-xs text-fg-hint">
        {t('sourceSettings.relay.keyframes')}
      </p>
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
        <SettingField label={t('sourceSettings.relay.key')}>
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
                className={TOUCH_BUTTON}
                disabled={locked || isRenewingKey}
                onClick={() => setAskNewKey(true)}
              >
                {t('sourceSettings.relay.newKey')}
              </Button>
            </div>
          )}
        </SettingField>
      )}
      <SettingField
        label={t('sourceSettings.relay.port')}
        description={t('sourceSettings.relay.portHint')}
      >
        {(id) => (
          <>
            <Input
              id={id}
              type="number"
              inputMode="numeric"
              min={1024}
              max={65535}
              value={port}
              readOnly={locked}
              onChange={(e) => setPort(e.target.value)}
              onBlur={savePort}
              className="max-w-32 read-only:cursor-not-allowed read-only:text-fg-hint"
              data-testid="ingest-port"
            />
            <FieldError message={portError} />
          </>
        )}
      </SettingField>
      <SaveError error={updateError} />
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
