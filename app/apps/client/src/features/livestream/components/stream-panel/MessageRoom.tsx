import { MessageText } from './MessageText'
import { useBroadcastMessage } from '../../hooks'

/** As long as the longest link that is shared. */
const LONG_LINK = 'https://hub.radiocrestin.ro/live/0000000000000000'

/**
 * The room the church's message takes with a link in it, unseen: it gives both
 * players' sides one height, before there is a link and after. The spaces are
 * those of ShareMessage's box and buttons. A very long message scrolls.
 */
export function MessageRoom() {
  const pieces = useBroadcastMessage(null)
  return (
    <div
      aria-hidden
      className="invisible max-h-70 overflow-hidden p-3 @max-md:pb-13 @max-md:touch:pb-16 @md:pr-50"
    >
      <p className="whitespace-pre-wrap px-3 py-2 text-sm [overflow-wrap:anywhere]">
        <MessageText pieces={pieces} link={LONG_LINK} />
      </p>
    </div>
  )
}
