import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { ConfirmModal } from '~/ui/modal'
import { ToolError } from './ToolError'
import { planText } from '../../utils/planText'
import { useRecordingAction } from '../hooks/useRecordingAction'
import type { AiMixingImport } from '../types'

interface AiMixingImportStripProps {
  running: AiMixingImport
  canControl: boolean
}

/**
 * The import from AI Mixing under way: how many recordings are over, how far
 * it is, why it waits when it does, and Cancel, which keeps those already
 * over.
 */
export function AiMixingImportStrip({
  running,
  canControl,
}: AiMixingImportStripProps) {
  const { t } = useTranslation('mixing')
  const [asking, setAsking] = useState(false)
  const cancel = useRecordingAction<object>('recording_import_ai_mixing_cancel')
  const percent = running.bytes
    ? Math.floor((running.bytesDone / running.bytes) * 100)
    : 0
  return (
    <section
      aria-label={t('recordings.aiMixing.progress')}
      data-testid="mixing-recordings-ai-mixing-import"
      className="flex flex-col gap-2 rounded-xl border border-line bg-panel px-4 py-3"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex min-w-48 flex-1 flex-col gap-1.5">
          <p className="flex items-baseline justify-between gap-3 text-sm text-fg tabular-nums">
            <span>
              {t('recordings.aiMixing.importing', {
                done: running.done,
                count: running.recordings,
              })}
            </span>
            <span className="text-fg-label">{percent}%</span>
          </p>
          <div
            role="progressbar"
            aria-valuenow={percent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={t('recordings.aiMixing.progress')}
            className="h-1 overflow-hidden rounded-full bg-field"
          >
            <div
              className="h-full bg-fg-label"
              style={{ width: `${percent}%` }}
            />
          </div>
        </div>
        {canControl && (
          <Button
            size="sm"
            variant="secondary"
            data-testid="mixing-recordings-ai-mixing-cancel"
            onClick={() => setAsking(true)}
            className="max-md:h-11"
          >
            {t('recordings.cancelImport.confirm')}
          </Button>
        )}
      </div>
      {running.waiting && (
        <p role="status" className="text-sm text-fg-hint">
          {t('recordings.aiMixing.waiting', {
            why: planText(running.waiting, t),
          })}
        </p>
      )}
      <ToolError error={cancel.error} />
      <ConfirmModal
        isOpen={asking}
        title={t('recordings.cancelImport.title')}
        message={t('recordings.aiMixing.cancelMessage')}
        confirmLabel={t('recordings.cancelImport.confirm')}
        variant="danger"
        isLoading={cancel.isPending}
        onConfirm={() =>
          cancel.mutate({}, { onSettled: () => setAsking(false) })
        }
        onCancel={() => setAsking(false)}
        testId="mixing-recordings-ai-mixing-cancel-confirm"
      />
    </section>
  )
}
