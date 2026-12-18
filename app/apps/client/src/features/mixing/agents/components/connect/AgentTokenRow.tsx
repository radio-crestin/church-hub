import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'

interface AgentTokenRowProps {
  onRotate: () => void
  isRotating: boolean
  rotated: boolean
}

/** The agent token: where it works, and New token (every agent is set up again). */
export function AgentTokenRow({
  onRotate,
  isRotating,
  rotated,
}: AgentTokenRowProps) {
  const { t } = useTranslation('mixing')
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line pt-3">
      <p className="min-w-0 flex-1 basis-56 text-sm text-fg-hint">
        {rotated ? t('agents.connect.rotated') : t('agents.connect.tokenHint')}
      </p>
      <Button
        variant="ghost"
        size="sm"
        onClick={onRotate}
        disabled={isRotating}
        data-testid="mixing-connect-agent-rotate"
        className="max-md:h-11"
      >
        {t('agents.connect.rotate')}
      </Button>
    </div>
  )
}
