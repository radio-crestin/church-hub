import { useTranslation } from 'react-i18next'

import { getApiUrl } from '~/config'
import { SILENT_WHILE_HIDDEN } from '~/features/kept-pages/utils/silentWhileHidden'
import type { AgentPage } from '../../types'

interface LocalPageFrameProps {
  /** A page a program on this computer serves: its `path` is set. */
  page: AgentPage & { path: string }
}

/**
 * A page a program on the Church Hub computer serves (an agent's script),
 * opened through Church Hub's address on every device. It is its own site:
 * no same-origin (the server also sends it as a sandbox), no bridge to the
 * app; it talks only to its program.
 */
export function LocalPageFrame({ page }: LocalPageFrameProps) {
  const { t } = useTranslation('mixing')
  if (page.live?.stoppedAt) {
    return (
      <p
        className="p-3 text-sm text-fg-hint"
        data-testid="mixing-page-local-stopped"
      >
        {t('agents.pages.localStopped')}
      </p>
    )
  }
  return (
    <iframe
      // A restarted program is a new version: the frame loads it again.
      key={page.version}
      title={page.title}
      src={`${getApiUrl() ?? ''}${page.path}`}
      allow={SILENT_WHILE_HIDDEN}
      sandbox="allow-scripts allow-forms allow-popups allow-modals allow-downloads"
      referrerPolicy="no-referrer"
      data-testid="mixing-page-local-frame"
      data-page-id={page.id}
      className="min-h-0 w-full flex-1 rounded-lg border border-line bg-app"
    />
  )
}
