import { TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { planText } from '../../utils/planText'
import type { Recording } from '../types'

/** What an imported recording doesn't have (a track whose sound was gone, any sound at all), over its tracks; nothing for a whole one. */
export function IncompleteText({ recording }: { recording: Recording }) {
  const { t } = useTranslation('mixing')
  const { imported, error, status } = recording
  const lines = [
    ...(imported && status === 'interrupted' && error ? [error] : []),
    ...(imported?.missing ?? []),
    ...(imported?.silent ? [{ key: 'aiMixingRecordings.silentHere' }] : []),
  ].map((text) => planText(text, t))
  if (lines.length === 0) return null
  return (
    <div
      data-testid="mixing-recordings-incomplete"
      className="flex items-start gap-2 border-b border-line px-4 py-2 text-sm text-warning"
    >
      <TriangleAlert
        aria-hidden="true"
        strokeWidth={1.75}
        className="mt-[3px] h-3.5 w-3.5 shrink-0"
      />
      <div className="flex min-w-0 flex-col gap-0.5">
        {lines.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
    </div>
  )
}
