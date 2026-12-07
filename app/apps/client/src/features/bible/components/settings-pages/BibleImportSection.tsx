import { FileUp, Info, Loader2 } from 'lucide-react'
import { type ChangeEvent, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings'
import { Button } from '~/ui/button'
import { AlertModal } from '~/ui/modal'
import { useImportTranslation } from '../../hooks'

/** Adds a translation from an XML file, with the formats it reads. */
export function BibleImportSection() {
  const { t } = useTranslation('bible')
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [importError, setImportError] = useState<string | null>(null)
  const { mutateAsync: importTranslation, isPending: isImporting } =
    useImportTranslation()

  const handleFileSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    try {
      const text = await file.text()
      const suggestedName = file.name.replace(/\.xml$/i, '').replace(/-/g, ' ')

      await importTranslation({
        xmlContent: text,
        name: suggestedName,
        abbreviation: suggestedName.substring(0, 10).toUpperCase(),
        language: 'ro',
      })
    } catch (error) {
      setImportError(error instanceof Error ? error.message : t('import.error'))
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  return (
    <SettingsSection
      title={t('settings.import.title')}
      description={t('settings.import.description')}
      icon={FileUp}
      actions={
        <Button
          onClick={() => fileInputRef.current?.click()}
          disabled={isImporting}
        >
          {isImporting ? (
            <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
          ) : (
            <FileUp className="h-4 w-4" strokeWidth={1.5} />
          )}
          {t('settings.import.button')}
        </Button>
      }
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".xml"
        onChange={handleFileSelect}
        className="hidden"
      />

      <div className="rounded-lg border border-line-strong bg-selected p-4">
        <div className="flex items-start gap-3">
          <Info
            className="mt-0.5 h-5 w-5 flex-shrink-0 text-fg"
            strokeWidth={1.5}
          />
          <div className="text-sm">
            <p className="mb-2 font-medium text-fg">
              {t('settings.import.formatTitle')}
            </p>
            <p className="mb-2 text-fg">{t('settings.import.formatSimple')}</p>
            <p className="text-fg">
              {t('settings.import.formatExamples')}{' '}
              <a
                href="https://github.com/radio-crestin/open-bibles"
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-fg"
              >
                github.com/radio-crestin/open-bibles
              </a>
            </p>
          </div>
        </div>
      </div>

      <AlertModal
        isOpen={!!importError}
        title={t('import.errorTitle')}
        message={importError || ''}
        onClose={() => setImportError(null)}
        variant="error"
      />
    </SettingsSection>
  )
}
