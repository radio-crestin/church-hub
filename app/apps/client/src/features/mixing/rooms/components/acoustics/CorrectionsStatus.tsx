import { useTranslation } from 'react-i18next'

interface CorrectionsStatusProps {
  /** ISO time of the last apply, while its corrections are on the console. */
  appliedAt: string | null
  /** What the last Apply here answered. */
  applied: { skipped?: unknown[]; manual: string[]; note?: string } | null
  undone: boolean
}

/** Whether this measurement's corrections are on the console, and what Apply left to do by hand. */
export function CorrectionsStatus({
  appliedAt,
  applied,
  undone,
}: CorrectionsStatusProps) {
  const { t, i18n } = useTranslation('mixing')
  const skipped = applied?.skipped?.length ?? 0
  const lines = [
    undone ? t('rooms.acoustics.undone') : null,
    !undone && appliedAt
      ? t('rooms.acoustics.appliedAt', {
          time: new Date(appliedAt).toLocaleString(i18n.language, {
            dateStyle: 'medium',
            timeStyle: 'short',
          }),
        })
      : null,
    skipped > 0 ? t('rooms.acoustics.skipped', { count: skipped }) : null,
    applied?.manual.length ? t('rooms.acoustics.manual') : null,
  ].filter((line) => line !== null)
  if (lines.length === 0) return null
  return (
    <ul
      className="flex flex-col gap-1 rounded-lg border border-line bg-app px-3 py-2 text-sm text-fg-label"
      data-testid="room-acoustics-status"
    >
      {lines.map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>
  )
}
