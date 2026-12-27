import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { AutomationItem } from '../../types'
import { settingsPlace } from '../../utils/settingsPlace'

const LOOK =
  'inline-flex h-8 shrink-0 items-center justify-center gap-1 rounded-lg border border-line-strong bg-raised pl-3 pr-2 text-sm font-medium text-fg max-md:w-11 max-md:px-0 touch:min-h-11'

interface OpenAutomationProps {
  item: AutomationItem
  /** Whether this person may open it: when not, only its room is kept, so the switches stay in line. */
  opens: boolean
  /** The sentence it opens, for a screen reader. */
  sentence: string
}

/** Opens an automation's settings. The whole row around it presses it too. */
export function OpenAutomation({ item, opens, sentence }: OpenAutomationProps) {
  const { t } = useTranslation('automations')
  const label = (
    <>
      <span className="max-md:hidden">{t('row.open')}</span>
      <ChevronRight
        aria-hidden
        strokeWidth={1.5}
        className="h-4 w-4 max-md:h-5 max-md:w-5"
      />
    </>
  )
  if (!opens) {
    return (
      <span aria-hidden className={`${LOOK} invisible`}>
        {label}
      </span>
    )
  }
  return (
    <Link
      {...settingsPlace(item)}
      aria-label={t('row.openThis', { sentence })}
      className={`${LOOK} after:absolute after:inset-0 group-hover:border-fg-hint focus:outline-none focus-visible:ring-2 focus-visible:ring-focus`}
    >
      {label}
    </Link>
  )
}
