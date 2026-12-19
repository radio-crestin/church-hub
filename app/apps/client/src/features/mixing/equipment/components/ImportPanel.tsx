import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { Input } from '~/ui/input'
import { SegmentedTabs } from '../../agents/components/SegmentedTabs'
import { NotesField } from '../../stage/components/NotesField'
import {
  type ImportKind,
  type ImportSource,
  useImportMicFile,
} from '../hooks/useImportMicFile'

const WAYS = ['file', 'text', 'url'] as const
type Way = (typeof WAYS)[number]
const ACCEPT = '.txt,.cal,.frd,.csv,.rtf,.ods,.xlsx,.zip'

interface ImportPanelProps {
  micId: string
  kind: ImportKind
  canSetup: boolean
}

/** Imports a measurement mic's calibration (or a mic's response curve): a file from this device, pasted text or an https link. */
export function ImportPanel({ micId, kind, canSetup }: ImportPanelProps) {
  const { t } = useTranslation('mixing')
  const importing = useImportMicFile(micId, kind)
  const [way, setWay] = useState<Way>('file')
  const [file, setFile] = useState<File | null>(null)
  const [text, setText] = useState('')
  const [url, setUrl] = useState('')
  const source: ImportSource | null =
    way === 'file'
      ? file && { file }
      : way === 'text'
        ? text.trim()
          ? { text }
          : null
        : url.trim().startsWith('https://')
          ? { url: url.trim() }
          : null
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (source) importing.mutate(source)
  }

  return (
    <form
      onSubmit={submit}
      className="flex flex-col gap-3"
      data-testid="mixing-equipment-import"
    >
      <div>
        <h3 className="text-sm font-medium text-fg">
          {t(`equipment.import.${kind}Title`)}
        </h3>
        <p className="text-xs text-fg-hint">
          {t(`equipment.import.${kind}Hint`)}
        </p>
      </div>
      <SegmentedTabs
        label={t('equipment.import.way')}
        options={WAYS}
        value={way}
        onChange={(next) => {
          importing.reset()
          setWay(next)
        }}
        optionLabel={(option) => t(`equipment.import.ways.${option}`)}
        testId="mixing-equipment-import-way"
      />
      {way === 'file' && (
        <input
          type="file"
          accept={ACCEPT}
          aria-label={t('equipment.import.ways.file')}
          disabled={!canSetup}
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          data-testid="mixing-equipment-import-file"
          className="text-sm text-fg-label file:mr-3 file:h-11 file:rounded-lg file:border-0 file:bg-field file:px-3 file:text-sm file:font-medium file:text-fg hover:file:bg-hover md:file:h-9"
        />
      )}
      {way === 'text' && (
        <div data-testid="mixing-equipment-import-text">
          <NotesField
            id="equipment-import-text"
            value={text}
            disabled={!canSetup}
            placeholder={t('equipment.import.textPlaceholder')}
            onChange={setText}
          />
        </div>
      )}
      {way === 'url' && (
        <Input
          type="url"
          inputMode="url"
          aria-label={t('equipment.import.ways.url')}
          placeholder="https://"
          value={url}
          disabled={!canSetup}
          onChange={(e) => setUrl(e.target.value)}
          className="max-md:h-11"
          data-testid="mixing-equipment-import-url"
        />
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="submit"
          className="h-11 md:h-9"
          disabled={!canSetup || !source || importing.isPending}
          data-testid="mixing-equipment-import-submit"
        >
          {importing.isPending
            ? t('equipment.import.importing')
            : t('equipment.import.submit')}
        </Button>
        <p className="min-w-0 flex-1 text-xs text-fg-hint">
          {canSetup ? t('equipment.import.limits') : t('equipment.needsSetup')}
        </p>
      </div>
      {importing.error && (
        <p className="text-sm text-fg" role="alert">
          {importing.error.message}
        </p>
      )}
      {importing.isSuccess && (
        <p
          className="text-sm text-fg-label"
          role="status"
          data-testid="mixing-equipment-imported"
        >
          {t(`equipment.import.${kind}Done`)}
        </p>
      )}
    </form>
  )
}
