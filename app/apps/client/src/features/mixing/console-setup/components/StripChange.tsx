import { ChevronRight, TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { DiffGroup } from '../types'
import { fieldText } from '../utils/fieldText'
import { readableValue } from '../utils/readableValue'
import { riskKey } from '../utils/riskKey'
import { stripText } from '../utils/stripText'

interface StripChangeProps {
  group: DiffGroup
  risks: string[]
}

/** One strip's changes: its name and count, why it needs a look, then field by field, old → new. */
export function StripChange({ group, risks }: StripChangeProps) {
  const { t } = useTranslation('mixing')
  return (
    <li className="border-b border-line last:border-b-0">
      <details
        className="group"
        data-testid={`mixing-console-setup-strip-${group.strip}`}
      >
        <summary className="flex min-h-11 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus list-none flex-wrap items-center gap-x-2 gap-y-1 px-2 py-2 hover:bg-hover md:min-h-9">
          <ChevronRight
            strokeWidth={1.75}
            className="h-3.5 w-3.5 shrink-0 text-fg-hint transition-transform group-open:rotate-90"
          />
          <span className="w-20 shrink-0 text-sm text-fg">
            {stripText(group.strip, group.stripLabel, t)}
          </span>
          <span className="min-w-0 flex-1 truncate text-sm text-fg-label">
            {group.stripName}
          </span>
          {risks.length > 0 && (
            <span className="order-last flex basis-full flex-wrap items-center gap-1 pl-6 sm:order-none sm:basis-auto sm:pl-0">
              <TriangleAlert
                strokeWidth={1.75}
                role="img"
                aria-label={t('consoleSetup.needsLook')}
                className="h-3.5 w-3.5 text-fg-label"
              />
              {risks.map((r) => (
                <span
                  key={r}
                  className="rounded border border-line px-1.5 text-xs text-fg"
                >
                  {t(`consoleSetup.risks.${riskKey(r)}`, { defaultValue: r })}
                </span>
              ))}
            </span>
          )}
          <span className="shrink-0 text-xs tabular-nums text-fg-hint">
            {t('consoleSetup.fields', { count: group.count })}
          </span>
        </summary>
        <div className="flex flex-col gap-2 px-2 pb-3 pl-8">
          {group.categories.map((c) => (
            <div key={c.category}>
              <h3 className="text-xs text-fg-hint">
                {t(`consoleSetup.scene.category.${c.category}`, {
                  defaultValue: c.categoryLabel,
                })}
              </h3>
              <ul className="text-sm">
                {c.entries.map((e) => (
                  <li
                    key={e.address}
                    className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 py-0.5"
                  >
                    <span className="truncate text-fg-label">
                      {fieldText(e, t)}
                    </span>
                    <span className="tabular-nums text-fg">
                      <span className="text-fg-hint">
                        {readableValue(e.oldDisplay)}
                      </span>
                      {' → '}
                      {readableValue(e.newDisplay)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </details>
    </li>
  )
}
