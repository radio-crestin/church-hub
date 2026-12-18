import { TriangleAlert, Wrench } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { PlanText } from '../../types'
import { planText } from '../../utils/planText'

interface SetupNotesProps {
  warnings: PlanText[]
  manualSteps: PlanText[]
}

/** What to know before applying, and what the console needs by hand. */
export function SetupNotes({ warnings, manualSteps }: SetupNotesProps) {
  const { t } = useTranslation('mixing')
  if (!warnings.length && !manualSteps.length) return null
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-line bg-field p-3 text-sm">
      {warnings.length > 0 && (
        <section aria-label={t('consoleSetup.warnings')}>
          <ul
            className="flex flex-col gap-1.5"
            data-testid="mixing-console-setup-warnings"
          >
            {warnings.map((w, i) => (
              <li key={`${w.key}-${i}`} className="flex gap-2 text-fg">
                <TriangleAlert
                  strokeWidth={1.75}
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-fg-label"
                />
                {planText(w, t)}
              </li>
            ))}
          </ul>
        </section>
      )}
      {manualSteps.length > 0 && (
        <section aria-label={t('consoleSetup.manualSteps')}>
          <h3 className="pb-1 text-xs text-fg-hint">
            {t('consoleSetup.manualSteps')}
          </h3>
          <ul className="flex flex-col gap-1.5">
            {manualSteps.map((s, i) => (
              <li key={`${s.key}-${i}`} className="flex gap-2 text-fg-label">
                <Wrench
                  strokeWidth={1.75}
                  className="mt-0.5 h-3.5 w-3.5 shrink-0"
                />
                {planText(s, t)}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
