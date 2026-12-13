import { Loader2, Save } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { S3StorageFields, useS3StorageForm } from '~/features/s3-storage'
import { useToast } from '~/ui/toast'
import { primaryButton } from './buttonStyles'
import { SectionHeading } from './SectionHeading'
import { useS3Storage, useSaveS3Storage } from '../hooks/useS3Storage'

/** The user's S3-compatible bucket, where shared categories are published. */
export function S3StorageSection() {
  const { t } = useTranslation('songDiscovery')
  const { showToast } = useToast()
  const { data: storage, isLoading } = useS3Storage()
  const saveStorage = useSaveS3Storage()
  const { form, setForm, keepsSecret } = useS3StorageForm(storage, 'church-hub')

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    try {
      await saveStorage.mutateAsync(form)
      showToast(t('songSources.storage.saved'), 'success')
    } catch (error) {
      showToast(
        t('songSources.storage.saveFailed', {
          error: (error as Error).message,
        }),
        'error',
      )
    }
  }

  return (
    <section className="space-y-3">
      <SectionHeading
        title={t('songSources.storage.title')}
        description={t('songSources.storage.description')}
      />
      {!isLoading && (
        <form onSubmit={handleSubmit} className="space-y-3">
          <S3StorageFields
            form={form}
            onChange={setForm}
            keepsSecret={keepsSecret}
          />
          <button
            type="submit"
            disabled={saveStorage.isPending}
            className={primaryButton}
          >
            {saveStorage.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            {t('songSources.storage.save')}
          </button>
        </form>
      )}
    </section>
  )
}
