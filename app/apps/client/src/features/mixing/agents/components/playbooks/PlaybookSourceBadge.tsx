import { useTranslation } from 'react-i18next'

import type { PlaybookSource } from '../../playbookTypes'

/** Built-in, Customized or Yours, quiet grey. */
export function PlaybookSourceBadge({ source }: { source: PlaybookSource }) {
  const { t } = useTranslation('mixing')
  return (
    <span
      data-testid="mixing-playbook-source"
      data-source={source}
      className="shrink-0 rounded-md bg-field px-1.5 py-0.5 text-xs font-medium text-fg-label"
    >
      {t(`agents.playbooks.source.${source}`)}
    </span>
  )
}
