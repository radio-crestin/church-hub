import { type ReactNode, useId } from 'react'
import { useTranslation } from 'react-i18next'

import type { TemplateGroupKey } from '../utils/groupTemplates'

interface TemplateGroupProps {
  group: TemplateGroupKey
  children: ReactNode
}

/** The templates of one kind or church season, under its name. */
export function TemplateGroup({ group, children }: TemplateGroupProps) {
  const { t } = useTranslation('presentation')
  const titleId = useId()
  return (
    <section aria-labelledby={titleId} data-testid={`template-group-${group}`}>
      <h2 id={titleId} className="mb-3 text-sm font-semibold text-fg">
        {t(`templates.groups.${group}`)}
      </h2>
      {children}
    </section>
  )
}
