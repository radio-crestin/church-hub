import { CloudUpload } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { S3StorageFields, useS3StorageForm } from '~/features/s3-storage'
import { SettingsStatusDot } from '~/features/settings'
import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { Button } from '~/ui/button/Button'
import { SwitchRow } from '~/ui/switch/SwitchRow'
import { useToast } from '~/ui/toast'
import { StreamUrlPreview } from './StreamUrlPreview'
import { useHlsConfig } from '../hooks/useHlsConfig'
import type { HlsTestResult } from '../types'

/**
 * Whether each livestream goes to the bucket, and which bucket: its fields,
 * a test that writes and deletes a tiny object, and where streams land.
 */
export function HlsStorageSection() {
  const { t } = useTranslation('livestream')
  const { showToast } = useToast()
  const { config, isLoading, save, test } = useHlsConfig()
  const { form, setForm, keepsSecret, isChanged } = useS3StorageForm(
    config,
    'livestreams',
  )
  const [isEnabled, setIsEnabled] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const isDirty = isChanged || isEnabled !== config?.isEnabled
  const [testResult, setTestResult] = useState<HlsTestResult | null>(null)

  useEffect(() => {
    if (config) setIsEnabled(config.isEnabled)
  }, [config])

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    try {
      await save.mutateAsync({ ...form, isEnabled })
      showToast(t('hls.storage.saved'), 'success')
    } catch (error) {
      showToast(
        t('hls.storage.saveFailed', { error: (error as Error).message }),
        'error',
      )
    }
  }

  const handleTest = async () => {
    setTestResult(null)
    // The test needs the same fields as a save: the browser names the missing.
    if (!formRef.current?.reportValidity()) return
    try {
      setTestResult(await test.mutateAsync(form))
    } catch (error) {
      setTestResult({ success: false, error: (error as Error).message })
    }
  }

  return (
    <SettingsSection
      title={t('hls.storage.title')}
      description={t('hls.storage.description')}
      icon={CloudUpload}
      testId="hls-settings-storage"
    >
      {!isLoading && (
        <form ref={formRef} onSubmit={handleSubmit} className="space-y-3">
          <SwitchRow
            label={t('hls.storage.enable')}
            description={
              isEnabled
                ? t('hls.storage.enabledHint')
                : t('hls.storage.offHint')
            }
            checked={isEnabled}
            onCheckedChange={setIsEnabled}
            testId="hls-enabled"
          />
          <S3StorageFields
            form={form}
            onChange={(next) => {
              setForm(next)
              setTestResult(null)
            }}
            keepsSecret={keepsSecret}
          />
          <StreamUrlPreview form={form} />
          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            {testResult && (
              <span
                role="status"
                data-testid="hls-test-result"
                className="inline-flex min-w-0 items-center gap-1.5 text-sm text-fg-body"
              >
                <SettingsStatusDot tone={testResult.success ? 'ok' : 'error'} />
                {testResult.success
                  ? t('hls.storage.testOk')
                  : t('hls.storage.testFailed', { error: testResult.error })}
              </span>
            )}
            <Button
              type="button"
              variant="secondary"
              onClick={handleTest}
              disabled={test.isPending}
            >
              {test.isPending
                ? t('hls.storage.testing')
                : t('hls.storage.test')}
            </Button>
            <Button type="submit" disabled={!isDirty || save.isPending}>
              {t('hls.storage.save')}
            </Button>
          </div>
        </form>
      )}
    </SettingsSection>
  )
}
