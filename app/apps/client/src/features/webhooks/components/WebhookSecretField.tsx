import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SettingField } from '~/features/livestream/components/settings-page/SettingField'
import { Button } from '~/ui/button'
import { Input } from '~/ui/input'
import { generateWebhookSecret } from '../utils/generateWebhookSecret'

interface WebhookSecretFieldProps {
  value: string
  onChange: (value: string) => void
  /** A saved secret stays when this is left empty (the URL is the same). */
  keepsSaved: boolean
  /** A saved secret, but for another URL: it must be entered again. */
  needsAgain: boolean
}

/**
 * The signing secret: typed or generated, shown until saved; afterwards the
 * server keeps it and never sends it back.
 */
export function WebhookSecretField({
  value,
  onChange,
  keepsSaved,
  needsAgain,
}: WebhookSecretFieldProps) {
  const { t } = useTranslation('webhooks')
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    await navigator.clipboard.writeText(value)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }
  const placeholder = keepsSaved
    ? t('form.secret.saved')
    : needsAgain
      ? t('form.secret.again')
      : t('form.secret.optional')

  return (
    <SettingField
      label={t('form.secret.label')}
      description={
        keepsSaved ? t('form.secret.hintSaved') : t('form.secret.hint')
      }
    >
      {(id) => (
        <>
          <div className="flex flex-wrap gap-2">
            <Input
              id={id}
              value={value}
              onChange={(e) => onChange(e.target.value)}
              placeholder={placeholder}
              required={needsAgain}
              autoComplete="off"
              spellCheck={false}
              className={`min-w-0 flex-1 basis-56 ${value ? 'font-mono' : ''}`}
              data-testid="webhook-secret"
            />
            <Button
              type="button"
              variant="secondary"
              onClick={() => onChange(generateWebhookSecret())}
            >
              {t('form.secret.generate')}
            </Button>
            {value && (
              <Button type="button" variant="secondary" onClick={copy}>
                {copied ? t('form.secret.copied') : t('form.secret.copy')}
              </Button>
            )}
          </div>
          {value && (
            <p className="mt-1.5 text-xs text-fg-hint">
              {t('form.secret.copyNow')}
            </p>
          )}
        </>
      )}
    </SettingField>
  )
}
