import { useTranslation } from 'react-i18next'

const STARTS = ['next', 'fullMix', 'voices', 'review'] as const

interface ConversationStartsProps {
  /** Says it to the agent, as if the person wrote it. */
  onSay: (text: string) => void
  /** While it connects nothing said would leave. */
  disabled: boolean
}

/** What a conversation nobody wrote in yet offers to begin with: a tap says it, and the agent proposes the playbook for it. */
export function ConversationStarts({
  onSay,
  disabled,
}: ConversationStartsProps) {
  const { t } = useTranslation('mixing')
  return (
    <ul
      aria-label={t('terminals.conversation.starts.label')}
      data-testid="mixing-conversation-starts"
      className="mt-4 flex flex-wrap justify-center gap-2"
    >
      {STARTS.map((start) => {
        const text = t(`terminals.conversation.starts.${start}`)
        return (
          <li key={start}>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onSay(text)}
              className="h-8 rounded-md border border-line px-3 text-sm text-fg-label hover:bg-field hover:text-fg disabled:opacity-50 focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-11"
            >
              {text}
            </button>
          </li>
        )
      })}
    </ul>
  )
}
