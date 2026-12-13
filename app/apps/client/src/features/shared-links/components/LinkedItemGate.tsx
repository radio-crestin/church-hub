import { Link2Off, Loader2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button/Button'
import { EmptyState } from '~/ui/page'
import type { LocalId } from '../hooks/useLocalId'
import type { LinkedKind } from '../service/findLocalId'

interface LinkedItemGateProps {
  kind: LinkedKind
  local: LocalId
  /** Back to the list the item is in. */
  onBack: () => void
  children: (id: number) => ReactNode
}

/**
 * The page of an item an address names: while it is looked for, a calm
 * "opening"; when it isn't on this device, says so with the way back;
 * else the page, with this database's id.
 */
export function LinkedItemGate({
  kind,
  local,
  onBack,
  children,
}: LinkedItemGateProps) {
  const { t } = useTranslation('common')
  if (local.state === 'found') return <>{children(local.id)}</>
  if (local.state === 'looking') {
    return (
      <div
        className="flex h-full items-center justify-center gap-2 text-sm text-fg-hint"
        data-testid="linked-item-looking"
      >
        <Loader2 strokeWidth={1.5} className="h-5 w-5 animate-spin" />
        {t(`linkedItem.${kind}.opening`)}
      </div>
    )
  }
  return (
    <div
      className="flex h-full items-center justify-center p-6"
      data-testid="linked-item-missing"
    >
      <EmptyState
        icon={Link2Off}
        title={t(`linkedItem.${kind}.missing`)}
        hint={t('linkedItem.missingHint')}
        action={
          <Button variant="secondary" onClick={onBack}>
            {t(`linkedItem.${kind}.back`)}
          </Button>
        }
      />
    </div>
  )
}
