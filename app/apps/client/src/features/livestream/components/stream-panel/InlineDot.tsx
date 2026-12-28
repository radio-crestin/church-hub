import { SettingsStatusDot } from '~/features/settings'

type DotProps = Parameters<typeof SettingsStatusDot>[0]

/** A status dot that runs along with the words after it. */
export function InlineDot(props: DotProps) {
  return (
    <span className="mr-1.5 inline-flex align-middle">
      <SettingsStatusDot {...props} />
    </span>
  )
}
