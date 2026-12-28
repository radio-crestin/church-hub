import type { StreamState } from './streamState'

const CENTRE = { cx: 14, cy: 14 }
const TURNING =
  'origin-center [transform-box:fill-box] motion-reduce:animate-none'

/**
 * What the livestream does, drawn on its button: a still record sign while it
 * waits, an arc turning around it while it starts, waves going out while it is
 * live, an arc turning back around a square while it stops. Reduced motion
 * keeps the four shapes and stops them moving.
 */
export function StreamStateIcon({ state }: { state: StreamState }) {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      className="size-11 shrink-0 lg:size-14"
      aria-hidden
    >
      {state === 'stopping' ? (
        <rect
          x={10}
          y={10}
          width={8}
          height={8}
          rx={1.5}
          className="fill-current"
          stroke="none"
        />
      ) : (
        <circle {...CENTRE} r={5} className="fill-current" stroke="none" />
      )}
      {state === 'idle' && <circle {...CENTRE} r={11} />}
      {(state === 'starting' || state === 'stopping') && (
        <>
          <circle {...CENTRE} r={11} className="opacity-35" />
          <circle
            {...CENTRE}
            r={11}
            pathLength={100}
            strokeDasharray="28 72"
            className={`animate-spin ${TURNING} ${state === 'stopping' ? '[animation-direction:reverse]' : ''}`}
          />
        </>
      )}
      {state === 'live' && (
        <>
          <circle {...CENTRE} r={8.5} className={`stream-wave ${TURNING}`} />
          <circle
            {...CENTRE}
            r={12}
            className={`stream-wave stream-wave-late ${TURNING}`}
          />
        </>
      )}
    </svg>
  )
}
