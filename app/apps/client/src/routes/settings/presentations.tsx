import { createFileRoute } from '@tanstack/react-router'

import { CountdownSettings } from '~/features/countdown/components/CountdownSettings'
import { SungMarksSettings } from '~/features/schedules/components/SungMarksSettings'
import { SettingsLeafGuard, SettingsSection } from '~/features/settings'

export const Route = createFileRoute('/settings/presentations')({
  component: PresentationsSettings,
})

function PresentationsSettings() {
  return (
    <SettingsLeafGuard itemId="presentations">
      <SettingsSection>
        <SungMarksSettings />
        <CountdownSettings />
      </SettingsSection>
    </SettingsLeafGuard>
  )
}
