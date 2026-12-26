import { TriangleAlert, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { HeaderIconButton } from '~/ui/button'
import { CopyButton } from '../../agents/components/connect/CopyButton'
import { MixingNotice } from '../../components/MixingNotice'
import { INSTALL_HINTS } from '../constants'
import type { NewTerminalProblem } from '../hooks/useNewTerminal'

interface NewTerminalNoticeProps {
  problem: NewTerminalProblem
  onDismiss: () => void
}

/** Why the terminal asked for didn't start: how to install its program, or what went wrong. */
export function NewTerminalNotice({
  problem,
  onDismiss,
}: NewTerminalNoticeProps) {
  const { t } = useTranslation('mixing')
  const command = 'missing' in problem ? INSTALL_HINTS[problem.missing] : null
  return (
    <div role="alert">
      <MixingNotice
        icon={TriangleAlert}
        testId="mixing-terminal-problem"
        action={
          <div className="flex shrink-0 items-center gap-1">
            {command && <CopyButton text={command} />}
            <HeaderIconButton
              label={t('terminals.new.dismiss')}
              onClick={onDismiss}
              data-testid="mixing-terminal-problem-dismiss"
            >
              <X size={16} strokeWidth={1.5} aria-hidden />
            </HeaderIconButton>
          </div>
        }
      >
        {'missing' in problem ? (
          <>
            {t('terminals.new.missing', {
              agent: t(`terminals.agents.${problem.missing}`),
            })}{' '}
            <code className="rounded-md bg-field px-2 py-1 font-mono text-xs break-words text-fg">
              {command}
            </code>
          </>
        ) : (
          t('terminals.new.failed', { error: problem.error })
        )}
      </MixingNotice>
    </div>
  )
}
