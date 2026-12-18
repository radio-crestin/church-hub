import { Copy, Smartphone } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button/Button'
import { FlashScreen } from './FlashScreen'
import type { SyncRun } from '../types'

interface SyncRunPanelProps {
  run: SyncRun
  canControl: boolean
  cancelling: boolean
  onCancel: () => void
}

/** A test that runs now: waiting for a flash screen (this one, or a phone's), recording, measuring. */
export function SyncRunPanel({
  run,
  canControl,
  cancelling,
  onCancel,
}: SyncRunPanelProps) {
  const { t } = useTranslation('mixing')
  const [flashing, setFlashing] = useState(false)
  const [copied, setCopied] = useState<string | null>(null)
  const copy = (url: string) => {
    void navigator.clipboard?.writeText(url).then(() => setCopied(url))
  }
  return (
    <div
      data-testid="obs-sync-run"
      data-status={run.status}
      className="flex flex-col gap-3 rounded-lg bg-field p-3"
      aria-live="polite"
    >
      <p className="text-sm font-medium text-fg">
        {t(`cameras.run.${run.status}`)}
      </p>
      {run.status === 'waiting' && (
        <>
          <p className="text-sm text-fg-label">
            {t('cameras.run.waitingHint')}
          </p>
          {canControl && (
            <Button
              onClick={() => setFlashing(true)}
              className="h-11 sm:h-9"
              data-testid="obs-sync-flash-here"
            >
              {t('cameras.run.flashHere')}
            </Button>
          )}
          {run.page && run.page.network.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <p className="flex items-center gap-2 text-xs text-fg-label">
                <Smartphone className="h-3.5 w-3.5" strokeWidth={1.75} />
                {t('cameras.run.phone')}
              </p>
              {run.page.network.map((url) => (
                <div key={url} className="flex items-center gap-1">
                  <a
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="min-w-0 flex-1 truncate rounded-md px-1 text-sm text-fg-body underline decoration-line-strong underline-offset-2 hover:text-fg"
                  >
                    {url}
                  </a>
                  <button
                    type="button"
                    onClick={() => copy(url)}
                    aria-label={
                      copied === url
                        ? t('cameras.run.copied')
                        : t('cameras.run.copy')
                    }
                    title={
                      copied === url
                        ? t('cameras.run.copied')
                        : t('cameras.run.copy')
                    }
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-fg-label hover:bg-hover hover:text-fg sm:h-8 sm:w-8"
                  >
                    <Copy className="h-4 w-4" strokeWidth={1.5} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </>
      )}
      {run.leftOutCameras && run.leftOutCameras.length > 0 && (
        <p className="text-xs text-fg-hint">
          {t('cameras.run.leftOut', {
            list: run.leftOutCameras
              .map((c) => `${c.name} (${c.why})`)
              .join(', '),
          })}
        </p>
      )}
      {canControl && (
        <Button
          variant="secondary"
          onClick={onCancel}
          disabled={cancelling}
          className="h-11 self-start sm:h-9"
        >
          {t('cameras.run.cancel')}
        </Button>
      )}
      {flashing && <FlashScreen onClose={() => setFlashing(false)} />}
    </div>
  )
}
