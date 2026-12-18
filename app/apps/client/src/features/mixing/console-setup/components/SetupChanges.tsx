import { useTranslation } from 'react-i18next'

import { StripChange } from './StripChange'
import type { ConsoleSetup } from '../types'
import { orderedChanges } from '../utils/orderedChanges'

/** Every parameter the setup writes, strip by strip, the ones that need a look first. */
export function SetupChanges({ setup }: { setup: ConsoleSetup }) {
  const { t } = useTranslation('mixing')
  const changes = orderedChanges(setup)
  if (!changes.length)
    return (
      <p className="px-2 py-6 text-sm text-fg-hint">
        {t('consoleSetup.noChanges')}
      </p>
    )
  return (
    <ul data-testid="mixing-console-setup-changes">
      {changes.map(({ group, risks }) => (
        <StripChange key={group.strip} group={group} risks={risks} />
      ))}
    </ul>
  )
}
