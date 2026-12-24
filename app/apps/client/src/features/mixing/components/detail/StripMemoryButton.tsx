import { Brain } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { CountedIconButton } from './CountedIconButton'
import { StripMemory } from '../../agents/components/memory/StripMemory'
import { useStripMemory } from '../../agents/hooks/useStripMemory'
import { HostFxDialog } from '../../hostfx/components/HostFxDialog'

/** What the console's memory says about the strip, behind an icon with how much there is; it opens in a dialog. */
export function StripMemoryButton({ name }: { name: string }) {
  const { t } = useTranslation('mixing')
  const [isOpen, setIsOpen] = useState(false)
  const rows = useStripMemory(name)
  const title = t('agents.memory.title')
  return (
    <>
      <CountedIconButton
        icon={Brain}
        label={rows.length > 0 ? `${title}: ${rows.length}` : title}
        count={rows.length}
        onClick={() => setIsOpen(true)}
        testId="mixing-detail-memory"
      />
      {isOpen && (
        <HostFxDialog
          title={`${title} · ${name}`}
          onClose={() => setIsOpen(false)}
          testId="mixing-memory-dialog"
        >
          <StripMemory name={name} rows={rows} />
        </HostFxDialog>
      )}
    </>
  )
}
