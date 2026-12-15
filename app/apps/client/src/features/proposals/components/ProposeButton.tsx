import { Send } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import {
  PHONE_PRIMARY_ACTION,
  PHONE_PRIMARY_LABEL,
} from '~/ui/page/phonePrimaryAction'
import { useProposalRole } from '../hooks/useProposalRole'
import { openProposeDialog } from '../store/proposeRequest'
import type { ProposeRequest } from '../types'

const BUTTON_CLASS = `inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-medium text-white transition-colors hover:bg-primary/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50 max-md:h-11 ${PHONE_PRIMARY_ACTION}`

/**
 * "Propose" in a page's header, for who may propose but not present: the
 * song, or the verse in focus (disabled while none is).
 */
export function ProposeButton({
  request,
  title,
}: {
  request: ProposeRequest | null
  title: string
}) {
  const { t } = useTranslation('proposals')
  const { canPropose } = useProposalRole()
  if (!canPropose) return null
  return (
    <button
      type="button"
      disabled={!request}
      onClick={() => request && openProposeDialog(request)}
      title={title}
      className={BUTTON_CLASS}
      data-testid="propose-button"
    >
      <Send size={16} strokeWidth={1.5} className="shrink-0" />
      <span className={PHONE_PRIMARY_LABEL}>{t('propose')}</span>
    </button>
  )
}
