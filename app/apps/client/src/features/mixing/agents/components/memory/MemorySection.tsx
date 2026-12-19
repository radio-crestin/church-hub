import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { MemoryPanel } from './MemoryPanel'
import type { MemoryScope } from '../../memoryTypes'
import { SegmentedTabs } from '../SegmentedTabs'

const SCOPES = ['device', 'room', 'agent'] as const satisfies MemoryScope[]

/**
 * Settings › Mixing › Agent memory: what agents remember from one session to the next, about
 * the console, the room, and how this church likes to mix (one memory every
 * agent shares, each row with its writer's name).
 */
export function MemorySection() {
  const { t } = useTranslation('mixing')
  const [scope, setScope] = useState<MemoryScope>('device')
  return (
    <SettingsSection testId="mixing-memory">
      <div className="flex flex-col gap-3">
        <SegmentedTabs
          label={t('agents.memory.scopesLabel')}
          options={SCOPES}
          value={scope}
          onChange={setScope}
          optionLabel={(option) => t(`agents.memory.scopes.${option}`)}
          testId="mixing-memory-scope"
        />
        <p className="text-sm text-fg-hint">
          {t(`agents.memory.hints.${scope}`)}
        </p>
        <MemoryPanel key={scope} scope={scope} />
      </div>
    </SettingsSection>
  )
}
