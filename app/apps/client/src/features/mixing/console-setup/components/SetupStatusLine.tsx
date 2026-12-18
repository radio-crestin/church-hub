import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import type { ConsoleSetup } from '../types'

interface SetupStatusLineProps {
  setup: ConsoleSetup
  canControl: boolean
  isConnected: boolean
  busy: boolean
  /** What is being written now: the console takes a few seconds for a whole setup. */
  pending: 'apply' | 'undo' | null
  onApply: () => void
  onUndo: () => void
}

const timeIn = (language: string) => (ms: number) =>
  new Date(ms).toLocaleTimeString(language, {
    hour: '2-digit',
    minute: '2-digit',
  })

/** Where the setup stands, with the one thing to do next: apply it after the review, or undo it. */
export function SetupStatusLine({
  setup,
  canControl,
  isConnected,
  busy,
  pending,
  onApply,
  onUndo,
}: SetupStatusLineProps) {
  const { t, i18n } = useTranslation('mixing')
  const time = timeIn(i18n.language)
  const open =
    setup.status === 'proposed' || setup.status === 'awaiting-approval'
  const text = pending
    ? t(`consoleSetup.pending.${pending}`, { count: setup.diff.count })
    : setup.status === 'awaiting-approval'
      ? t('consoleSetup.status.awaiting', { agent: setup.requestedBy })
      : setup.status === 'applied'
        ? t('consoleSetup.status.applied', {
            time: time(setup.appliedAt ?? setup.createdAt),
            count: setup.written ?? 0,
          })
        : setup.status === 'undone'
          ? t('consoleSetup.status.undone', {
              time: time(setup.undoneAt ?? setup.createdAt),
            })
          : setup.status === 'superseded'
            ? t('consoleSetup.status.superseded')
            : t('consoleSetup.status.proposed', {
                who: setup.createdBy,
                time: time(setup.createdAt),
              })
  return (
    <div
      className="flex flex-wrap items-center gap-3 border-t border-line pt-3"
      data-testid="mixing-console-setup-status"
      data-status={setup.status}
    >
      <p className="min-w-0 flex-1 text-sm text-fg-label" aria-live="polite">
        {text}
      </p>
      {open && (
        <Button
          className="h-11 md:h-9"
          disabled={
            !canControl || !isConnected || busy || setup.diff.count === 0
          }
          onClick={onApply}
          data-testid="mixing-console-setup-apply"
        >
          {pending === 'apply'
            ? t('consoleSetup.applying')
            : t('consoleSetup.apply', { count: setup.diff.count })}
        </Button>
      )}
      {setup.status === 'applied' && (
        <Button
          variant="secondary"
          className="h-11 md:h-9"
          disabled={!canControl || !isConnected || busy}
          onClick={onUndo}
          data-testid="mixing-console-setup-undo"
        >
          {pending === 'undo'
            ? t('consoleSetup.undoing')
            : t('consoleSetup.undo')}
        </Button>
      )}
    </div>
  )
}
