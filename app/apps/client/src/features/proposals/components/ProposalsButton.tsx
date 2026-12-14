import { Inbox } from 'lucide-react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

import { useAnchoredPopover } from '~/features/schedules/hooks/useAnchoredPopover'
import { IncomingProposals } from './IncomingProposals'
import { MyProposals } from './MyProposals'
import { useProposalRole } from '../hooks/useProposalRole'
import { useProposals } from '../hooks/useProposals'

const POPOVER_WIDTH = 400

const BUTTON_CLASS =
  'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-raised px-2.5 text-sm font-medium text-fg shadow-[inset_0_0_0_1px_var(--color-line)] transition-colors hover:bg-hover focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-11 max-md:min-w-11 max-md:justify-center'

/**
 * "Proposals" in a page's header, with how many wait: the operator's
 * incoming list to answer, or the proposer's own with their answers. Shown
 * only to who may propose or present.
 */
export function ProposalsButton() {
  const { t } = useTranslation('proposals')
  const { canPropose, canAnswer } = useProposalRole()
  const { data: proposals = [] } = useProposals()
  const width = Math.min(POPOVER_WIDTH, window.innerWidth - 16)
  const { buttonRef, popoverRef, anchor, open, close } =
    useAnchoredPopover(width)

  if (!canPropose && !canAnswer) return null
  const waiting = proposals.filter((p) => p.state === 'waiting')
  const label = waiting.length
    ? t('buttonWithCount', { count: waiting.length })
    : t('button')

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-expanded={anchor !== null}
        title={label}
        onClick={() => (anchor ? close() : open())}
        className={BUTTON_CLASS}
        data-testid="proposals-button"
      >
        <Inbox size={16} strokeWidth={1.5} className="text-fg-label" />
        <span className="max-sm:hidden">{t('button')}</span>
        {waiting.length > 0 && (
          <span
            className="min-w-[18px] rounded-full bg-selected px-1.5 text-xs leading-[18px] tabular-nums text-fg"
            data-testid="proposals-count"
          >
            {waiting.length}
          </span>
        )}
      </button>
      {anchor &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label={t('panel.title')}
            className="fixed z-50 flex max-h-[70dvh] flex-col overflow-hidden rounded-[10px] border border-line bg-panel shadow-popover"
            style={{ left: anchor.x, top: anchor.y, width }}
            data-testid="proposals-panel"
          >
            <h2 className="border-b border-line px-3 py-2.5 text-sm font-medium text-fg">
              {canAnswer ? t('panel.title') : t('panel.mine')}
            </h2>
            <div className="min-h-0 overflow-y-auto">
              {canAnswer ? (
                <IncomingProposals proposals={waiting} />
              ) : (
                <MyProposals proposals={proposals} />
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
