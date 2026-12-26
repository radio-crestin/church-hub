import { TriangleAlert, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { HeaderIconButton } from '~/ui/button'
import { MixingNotice } from '../../components/MixingNotice'

interface NewTerminalNoticeProps {
  /** What the server said. */
  problem: string
  onDismiss: () => void
}

/** Why the terminal asked for didn't start. */
export function NewTerminalNotice({
  problem,
  onDismiss,
}: NewTerminalNoticeProps) {
  const { t } = useTranslation('mixing')
  return (
    <div role="alert">
      <MixingNotice
        icon={TriangleAlert}
        testId="mixing-terminal-problem"
        action={
          <HeaderIconButton
            label={t('terminals.new.dismiss')}
            onClick={onDismiss}
            data-testid="mixing-terminal-problem-dismiss"
          >
            <X size={16} strokeWidth={1.5} aria-hidden />
          </HeaderIconButton>
        }
      >
        {t('terminals.new.failed', { error: problem })}
      </MixingNotice>
    </div>
  )
}
