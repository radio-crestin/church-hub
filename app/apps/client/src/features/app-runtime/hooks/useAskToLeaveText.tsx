import { type ReactNode, useState } from 'react'

import { UnsavedChangesModal } from '~/features/songs/components/UnsavedChangesModal'
import { goOnWithoutText, hasUnsaved } from '../service/unsavedText'

interface AskToLeaveText {
  /** Runs `leave` at once, or once the user agrees to lose their text. */
  askToLeaveText: (leave: () => void) => void
  isAsking: boolean
  /** To render, always: the question's dialog. */
  question: ReactNode
}

/**
 * For what closes every page (signing out, another person signing in): asks
 * first when something written isn't saved, on a hidden page too.
 */
export function useAskToLeaveText(): AskToLeaveText {
  const [asked, setAsked] = useState<{ leave: () => void } | null>(null)
  const isAsking = asked !== null
  return {
    isAsking,
    askToLeaveText: (leave) => {
      if (hasUnsaved()) setAsked({ leave })
      else leave()
    },
    question: (
      <UnsavedChangesModal
        isOpen={isAsking}
        onDiscard={() => {
          goOnWithoutText()
          setAsked(null)
          asked?.leave()
        }}
        onCancel={() => setAsked(null)}
      />
    ),
  }
}
