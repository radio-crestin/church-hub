import { CloudUpload } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  S3StorageFields,
  type S3StorageInput,
  useS3StorageForm,
} from '~/features/s3-storage'
import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { useEffectOnChange } from '~/hooks/useEffectOnChange'
import { Button } from '~/ui/button/Button'
import { SwitchRow } from '~/ui/switch/SwitchRow'
import { useToast } from '~/ui/toast'
import { StorageTestResult } from './StorageTestResult'
import { StreamUrlPreview } from './StreamUrlPreview'
import { useHlsConfig } from '../hooks/useHlsConfig'
import type { HlsTestResult } from '../types'

/**
 * Whether each livestream goes to the bucket, and which bucket: its fields,
 * a test that writes and deletes a tiny object (each save runs it too), and
 * where streams land.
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
  const testResult: HlsTestResult | undefined = test.error
    ? { success: false, error: test.error.message }
    : test.data

  useEffectOnChange(() => {
    if (config) setIsEnabled(config.isEnabled)
  }, [config])

  /** Saves, then tries what was saved: an address that opens nothing says so. */
  const saveForm = async (next: S3StorageInput) => {
    try {
      await save.mutateAsync({ ...next, isEnabled })
    } catch (error) {
      showToast(
        t('hls.storage.saveFailed', { error: (error as Error).message }),
        'error',
      )
      return
    }
    showToast(t('hls.storage.saved'), 'success')
    if (isEnabled || isChanged) test.mutate(next)
  }

  const handleTest = () => {
    // The test needs the same fields as a save: the browser names the missing.
    if (formRef.current?.reportValidity()) test.mutate(form)
  }

  return (
    <SettingsSection
      title={t('hls.storage.title')}
      description={t('hls.storage.description')}
      icon={CloudUpload}
      testId="hls-settings-storage"
    >
      {!isLoading && (
        <form
          ref={formRef}
          onSubmit={(event) => {
            event.preventDefault()
            void saveForm(form)
          }}
          className="space-y-3"
        >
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
              // Drops a test still under way too: it is of the form as it was.
              test.reset()
            }}
            keepsSecret={keepsSecret}
          />
          <StreamUrlPreview form={form} />
          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            {testResult && (
              <StorageTestResult
                result={testResult}
                onUseAddress={(publicBaseUrl) => {
                  const next = { ...form, publicBaseUrl }
                  setForm(next)
                  void saveForm(next)
                }}
                isSaving={save.isPending}
              />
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
