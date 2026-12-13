import { MousePointerClick } from 'lucide-react'

import { DEMO_URL } from '../../site'
import { usePage } from '../PageContext'

/**
 * Over the app while the pointer rests on it: the way into the real app.
 * A mouse's shortcut to the player's "Try the app" link, which keyboards
 * and screen readers use, so it stays out of their way.
 */
export function TryOverlay() {
  const { locale, strings } = usePage()
  const { demo } = strings.stage
  return (
    <div className="app-try" aria-hidden="true">
      <a
        href={`${DEMO_URL}?lang=${locale}`}
        className="app-try-button"
        tabIndex={-1}
        data-demo-try
      >
        <MousePointerClick size={18} strokeWidth={1.75} aria-hidden="true" />
        {demo.start}
      </a>
      <p className="app-try-note">{demo.note}</p>
    </div>
  )
}
