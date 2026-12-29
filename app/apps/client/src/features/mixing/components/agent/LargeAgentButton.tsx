import { useNavigate } from '@tanstack/react-router'
import { Maximize2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { usePermissions } from '~/provider/permissions-provider'
import { Button } from '~/ui/button'
import { TERMINAL_VIEW_PERMISSIONS } from '../../terminals/constants'

/** From the agent beside the faders to the same conversation, large, on Agents. */
export function LargeAgentButton() {
  const { t } = useTranslation('mixing')
  const navigate = useNavigate()
  const { hasAnyPermission } = usePermissions()
  if (!hasAnyPermission(TERMINAL_VIEW_PERMISSIONS)) return null
  return (
    <Button
      variant="ghost"
      size="sm"
      className="gap-1.5! px-2! max-md:h-11"
      onClick={() =>
        void navigate({ to: '/mixing', search: { view: 'agents' } })
      }
      data-testid="mixing-agent-large"
    >
      <Maximize2 aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
      {t('agent.large')}
    </Button>
  )
}
