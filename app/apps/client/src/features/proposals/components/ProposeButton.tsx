import { Send } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import {
  PHONE_PRIMARY_ACTION,
  PHONE_PRIMARY_LABEL,
} from '~/ui/page/phonePrimaryAction'
import { useProposalRole } from '../hooks/useProposalRole'
import { openProposeDialog } from '../store/proposeRequest'
import type { ProposeRequest } from '../types'

// The proposer's main action, as big as a thumb wants it on every screen.
const BUTTON_CLASS = `inline-flex h-12 min-w-12 shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-medium text-white transition-colors hover:bg-primary/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50 ${PHONE_PRIMARY_ACTION}`

/**
 * "Propose" in a page's header, for who may propose but not present: their
 * main action, a big primary button (filling the actions row on a phone) for
 * the song, or the verse in focus (disabled while none is). Who presents
 * never sees it.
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
      <Send size={18} strokeWidth={1.5} className="shrink-0" />
      <span className={PHONE_PRIMARY_LABEL}>{t('propose')}</span>
    </button>
  )
}
