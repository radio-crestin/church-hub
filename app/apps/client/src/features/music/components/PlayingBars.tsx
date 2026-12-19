/** Each bar's height when it stands still (paused, or reduced motion). */
const REST_HEIGHTS = [0.55, 1, 0.75]
/** Offsets into the bounce, so the bars never move together. */
const DELAYS = ['0s', '-0.45s', '-0.25s']

/**
 * Three equalizer bars: bouncing while the track plays, still while it is
 * paused or when the system asks for reduced motion.
 */
export function PlayingBars({
  animated,
  size = 'h-3.5 w-3.5',
  className = '',
}: {
  animated: boolean
  /** Its box; the bars keep their proportions in it. */
  size?: string
  className?: string
}) {
  return (
    <span
      aria-hidden="true"
      data-testid="music-playing-bars"
      data-animated={animated || undefined}
      className={`flex ${size} items-end justify-between ${className}`}
    >
      {REST_HEIGHTS.map((rest, index) => (
        <span
          key={rest}
          className={`h-full w-[22%] origin-bottom rounded-full bg-current ${
            animated
              ? 'motion-safe:animate-[playing-bar_0.9s_ease-in-out_infinite]'
              : ''
          }`}
          style={{
            transform: `scaleY(${rest})`,
            animationDelay: DELAYS[index],
          }}
        />
      ))}
    </span>
  )
}
