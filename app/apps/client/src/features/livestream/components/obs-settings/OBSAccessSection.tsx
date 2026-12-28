import { KeyRound } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { useEffectOnChange } from '~/hooks/useEffectOnChange'
import { Button } from '~/ui/button/Button'
import { Input } from '~/ui/input'
import { useOBSConfig } from '../../hooks'
import { generateSecurePassword } from '../../utils'
import { CopyValue } from '../settings-page/CopyValue'
import { SettingField } from '../settings-page/SettingField'
import { SettingFieldRow } from '../settings-page/SettingFieldRow'

/** Where OBS runs and the WebSocket password both sides use. */
export function OBSAccessSection() {
  const { t } = useTranslation('livestream')
  const { config, update, isUpdating } = useOBSConfig()
  const generatedPassword = useMemo(() => generateSecurePassword(), [])
  const [host, setHost] = useState('localhost')
  const [port, setPort] = useState(4455)
  const password = config?.password || generatedPassword

  useEffectOnChange(() => {
    if (!config) return
    setHost(config.host)
    setPort(config.port)
  }, [config])

  const isDirty =
    !!config &&
    (host !== config.host ||
      port !== config.port ||
      !(config.password || config.passwordSet))

  return (
    <SettingsSection
      title={t('obsSettings.access.title')}
      description={t('obsSettings.access.description')}
      icon={KeyRound}
      testId="obs-settings-access"
    >
      <SettingFieldRow>
        <SettingField
          label={t('obs.setup.addressTitle')}
          description={t('obs.setup.addressDescription')}
        >
          {(id) => (
            <Input
              id={id}
              value={host}
              onChange={(e) => setHost(e.target.value)}
              placeholder={t('obs.setup.addressPlaceholder')}
            />
          )}
        </SettingField>
        <SettingField
          label={t('obs.port')}
          description={t('obsSettings.access.portHint')}
        >
          {(id) => (
            <Input
              id={id}
              type="number"
              value={port}
              onChange={(e) =>
                setPort(Number.parseInt(e.target.value, 10) || 4455)
              }
            />
          )}
        </SettingField>
      </SettingFieldRow>
      <SettingField
        label={t('obs.password')}
        description={t('obs.setup.step3Description')}
      >
        {() => <CopyValue value={password} />}
      </SettingField>
      <div className="flex justify-end pt-2">
        <Button
          onClick={() =>
            update({
              host: host || 'localhost',
              port,
              password,
              autoConnect: config?.autoConnect ?? true,
            })
          }
          disabled={!isDirty || isUpdating}
        >
          {t('obsSettings.access.save')}
        </Button>
      </div>
    </SettingsSection>
  )
}
