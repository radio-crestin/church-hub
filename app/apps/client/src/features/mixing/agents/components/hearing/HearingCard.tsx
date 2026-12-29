import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { useEffectOnChange } from '~/hooks/useEffectOnChange'
import { Input } from '~/ui/input'
import { Select } from '~/ui/select'
import { SwitchRow } from '~/ui/switch/SwitchRow'
import { CodexEarRow } from './CodexEarRow'
import { OpenRouterFields } from './OpenRouterFields'
import type {
  HearingChange,
  HearingProvider,
  HearingSettings,
} from '../../hearingTypes'
import { useMixingTool } from '../../hooks/useMixingTool'
import { useMixingToolAction } from '../../hooks/useMixingToolAction'

const PROVIDERS: HearingProvider[] = ['codex', 'gemini', 'openrouter', 'openai']

interface HearingCardProps {
  canSetup: boolean
}

/**
 * Settings › Mixing › Listening and analysis: whether agents may have short clips heard (on unless someone turned it off) and by whom:
 * this computer's Codex with its ChatGPT sign-in, or a service with a key. It says plainly where clips go.
 */
export function HearingCard({ canSetup }: HearingCardProps) {
  const { t } = useTranslation('mixing')
  const id = useId()
  const settings = useMixingTool<HearingSettings>(
    'analysis',
    'app_hearing_settings',
    {},
    canSetup,
  )
  const change = useMixingToolAction<HearingChange>(
    'analysis',
    'app_hearing_settings',
  )
  const data = settings.data
  const [model, setModel] = useState('')
  useEffectOnChange(() => setModel(data?.model ?? ''), [data?.model])
  if (!data) return null

  const canAllow = data.canAllow ?? false
  const locked = !canSetup || !canAllow
  const keyed = data.provider === 'codex' ? null : data.provider

  return (
    <SettingsSection
      title={t('agents.hearing.title')}
      description={t('agents.hearing.description')}
      testId="mixing-hearing"
    >
      <div className="mt-2 flex flex-col gap-3">
        <SwitchRow
          label={t('agents.hearing.allow')}
          description={t(
            canAllow ? 'agents.hearing.allowHint' : 'agents.hearing.adminOnly',
          )}
          checked={data.allowed}
          onCheckedChange={(on) => change.mutate({ allowed: on })}
          disabled={!canSetup || (!data.allowed && !canAllow)}
          testId="mixing-hearing-allow"
        />
        {data.allowed && (
          <p className="text-sm text-fg" data-testid="mixing-hearing-sends">
            {keyed
              ? t('agents.hearing.sendsTo', {
                  provider: t(`agents.hearing.providers.${keyed}`),
                  model: data.model,
                })
              : t('agents.hearing.sendsToCodex')}
          </p>
        )}
        {data.allowed && !keyed && <CodexEarRow canSignIn={canAllow} />}
        <div>
          <label
            htmlFor={`${id}-provider`}
            className="block text-sm font-medium text-fg"
          >
            {t('agents.hearing.provider')}
          </label>
          <Select
            id={`${id}-provider`}
            value={data.provider}
            options={PROVIDERS.map((value) => ({
              value,
              label: t(`agents.hearing.providers.${value}`),
            }))}
            onChange={(provider) => change.mutate({ provider })}
            disabled={locked}
            className="mt-2"
            testId="mixing-hearing-provider"
          />
          {keyed && !data.keys[keyed] && (
            <p className="mt-1.5 text-xs text-warning">
              {t(`agents.hearing.keyMissing.${keyed}`)}
            </p>
          )}
        </div>
        {keyed && (
          <div>
            <label
              htmlFor={`${id}-model`}
              className="block text-sm font-medium text-fg"
            >
              {t('agents.hearing.model')}
            </label>
            <p className="mt-0.5 text-xs text-fg-hint">
              {t('agents.hearing.modelHint')}
            </p>
            <Input
              id={`${id}-model`}
              value={model}
              onChange={(event) => setModel(event.target.value)}
              onBlur={() => {
                if (model.trim() !== data.model) {
                  change.mutate({ model: model.trim() })
                }
              }}
              disabled={locked}
              className="mt-2 max-md:h-11"
              data-testid="mixing-hearing-model"
            />
          </div>
        )}
        {data.provider === 'openrouter' && (
          <OpenRouterFields
            settings={data}
            disabled={locked}
            onChange={(next) => change.mutate(next)}
          />
        )}
      </div>
    </SettingsSection>
  )
}
