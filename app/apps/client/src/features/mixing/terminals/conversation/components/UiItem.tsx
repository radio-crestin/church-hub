import { Markdown } from './Markdown'
import { QuestionUi } from '../../../question-ui/components/QuestionUi'
import type { ConversationItem } from '../types'

type UiItemProps = { item: Extract<ConversationItem, { kind: 'ui' }> }

const noAnswer = () => {}

/** A component the agent shows to explain (show_ui), under its words; it asks nothing. */
export function UiItem({ item }: UiItemProps) {
  return (
    <div
      data-testid="mixing-conversation-ui"
      data-ui-type={item.ui.type}
      className="flex max-w-[min(100%,48rem)] flex-col gap-3 rounded-lg border border-line p-3"
    >
      {item.text && (
        <div className="text-sm leading-6 text-fg-body">
          <Markdown text={item.text} />
        </div>
      )}
      <QuestionUi ui={item.ui} disabled answer={null} onAnswer={noAnswer} />
    </div>
  )
}
