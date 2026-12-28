import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useEffectOnChange } from '~/hooks/useEffectOnChange'
import { Button } from '~/ui/button'
import { Input } from '~/ui/input'
import type { HearingChange, HearingSettings } from '../../hearingTypes'

interface OpenRouterFieldsProps {
  settings: HearingSettings
  disabled: boolean
  onChange: (change: HearingChange) => void
}

/** OpenRouter's key (kept sealed: only whether it is set comes back) and its address. */
export function OpenRouterFields({
  settings,
  disabled,
  onChange,
}: OpenRouterFieldsProps) {
  const { t } = useTranslation('mixing')
  const id = useId()
  const [key, setKey] = useState('')
  const [address, setAddress] = useState(settings.openrouterBaseUrl)
  useEffectOnChange(
    () => setAddress(settings.openrouterBaseUrl),
    [settings.openrouterBaseUrl],
  )
  const keySet = settings.keys.openrouter

  return (
    <div className="flex flex-col gap-3">
      <div>
        <label
          htmlFor={`${id}-key`}
          className="block text-sm font-medium text-fg"
        >
          {t('agents.hearing.openrouterKey')}
        </label>
        <p className="mt-0.5 text-xs text-fg-hint">
          {keySet
            ? t('agents.hearing.keySaved')
            : t('agents.hearing.openrouterKeyHint')}
        </p>
        <form
          className="mt-2 flex gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            onChange({ openrouterApiKey: key.trim() })
            setKey('')
          }}
        >
          <Input
            id={`${id}-key`}
            type="password"
            autoComplete="off"
            value={key}
            onChange={(event) => setKey(event.target.value)}
            placeholder={keySet ? '••••••••' : 'sk-or-…'}
            disabled={disabled}
            className="min-w-0 max-md:h-11"
            data-testid="mixing-hearing-openrouter-key"
          />
          <Button
            type="submit"
            variant="secondary"
            disabled={disabled || key.trim() === ''}
            className="shrink-0 whitespace-nowrap max-md:h-11"
            data-testid="mixing-hearing-openrouter-key-save"
          >
            {t('agents.hearing.saveKey')}
          </Button>
          {keySet && (
            <Button
              type="button"
              variant="ghost"
              disabled={disabled}
              className="shrink-0 whitespace-nowrap max-md:h-11"
              onClick={() => onChange({ openrouterApiKey: '' })}
            >
              {t('agents.hearing.removeKey')}
            </Button>
          )}
        </form>
      </div>
      <div>
        <label
          htmlFor={`${id}-address`}
          className="block text-sm font-medium text-fg"
        >
          {t('agents.hearing.address')}
        </label>
        <p className="mt-0.5 text-xs text-fg-hint">
          {t('agents.hearing.addressHint')}
        </p>
        <Input
          id={`${id}-address`}
          type="url"
          value={address}
          onChange={(event) => setAddress(event.target.value)}
          onBlur={() => {
            if (address.trim() && address !== settings.openrouterBaseUrl) {
              onChange({ openrouterBaseUrl: address.trim() })
            }
          }}
          disabled={disabled}
          className="mt-2 max-md:h-11"
          data-testid="mixing-hearing-openrouter-address"
        />
      </div>
    </div>
  )
}
