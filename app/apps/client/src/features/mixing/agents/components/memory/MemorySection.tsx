import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { MemoryPanel } from './MemoryPanel'
import { SetupCard } from '../../../components/setup/SetupCard'
import type { MemoryScope } from '../../memoryTypes'
import { SegmentedTabs } from '../SegmentedTabs'

const SCOPES = ['device', 'room', 'agent'] as const satisfies MemoryScope[]

/**
 * Setup › Memory: what agents remember from one session to the next, about
 * the console, the room, and how this church likes to mix (one memory every
 * agent shares, each row with its writer's name).
 */
export function MemorySection() {
  const { t } = useTranslation('mixing')
  const [scope, setScope] = useState<MemoryScope>('device')
  return (
    <SetupCard
      title={t('agents.memory.title')}
      description={t(`agents.memory.hints.${scope}`)}
      testId="mixing-memory"
    >
      <div className="flex flex-col gap-3">
        <SegmentedTabs
          label={t('agents.memory.scopesLabel')}
          options={SCOPES}
          value={scope}
          onChange={setScope}
          optionLabel={(option) => t(`agents.memory.scopes.${option}`)}
          testId="mixing-memory-scope"
        />
        <MemoryPanel key={scope} scope={scope} />
      </div>
    </SetupCard>
  )
}
