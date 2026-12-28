import type { ReactNode } from 'react'

/** What StreamPanel hands to the player it shows. */
export interface PlayerProps {
  playerSwitch: ReactNode
  problem: ReactNode
}

interface PlayerViewProps extends PlayerProps {
  /** How it does now, in at most two lines. */
  status: ReactNode
  tooltip?: string
  /** What else can be done with its link, as icons. */
  actions?: ReactNode
  /** The message to share, or the step that is missing. */
  children: ReactNode
  testId: string
}

/**
 * One player's side of the panel: the switch, how it does and its icons on
 * top, the message under them. Both have one height, whatever they hold; a
 * problem of the stream covers the message until it is closed.
 */
export function PlayerView({
  playerSwitch,
  problem,
  status,
  tooltip,
  actions,
  children,
  testId,
}: PlayerViewProps) {
  return (
    <div data-testid={testId}>
      <div className="flex flex-wrap content-center items-center gap-x-3 gap-y-1 border-b border-line px-3 @max-xl:h-23 @max-xl:touch:h-26 @xl:h-12 @xl:flex-nowrap @xl:touch:h-14">
        {playerSwitch}
        <div className="flex h-10 min-w-0 items-center @max-xl:order-last @max-xl:basis-full @xl:flex-1">
          <p
            data-testid="player-status"
            data-tooltip={tooltip}
            className="line-clamp-2 min-w-0 text-sm text-fg-label"
          >
            {status}
          </p>
        </div>
        <div className="ml-auto flex shrink-0 gap-1">{actions}</div>
      </div>
      <div className="relative @max-md:h-40 @max-md:touch:h-43 @md:h-25 @md:touch:h-31">
        <div className="absolute inset-0 overflow-y-auto p-3">{children}</div>
        {problem}
      </div>
    </div>
  )
}
