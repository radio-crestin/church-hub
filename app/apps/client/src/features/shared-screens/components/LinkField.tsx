import { CopyLinkButton } from './CopyLinkButton'
import { OpenLinkButton } from './OpenLinkButton'

interface LinkFieldProps {
  url: string
  /** Names the field for screen readers. */
  label: string
  testId: string
  /** Offer to open it in a new tab too. */
  canOpen?: boolean
}

/** A link as text, to select and copy, or open in a new tab. */
export function LinkField({
  url,
  label,
  testId,
  canOpen = true,
}: LinkFieldProps) {
  return (
    <div className="flex flex-col gap-2">
      <input
        readOnly
        value={url}
        aria-label={label}
        data-testid={testId}
        onFocus={(event) => event.currentTarget.select()}
        className="h-9 w-full min-w-0 rounded-[10px] bg-field px-3 text-base text-fg-body focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus md:text-sm"
      />
      <div className="flex gap-2">
        <CopyLinkButton
          url={url}
          testId={`${testId}-copy`}
          className="flex-1"
        />
        {canOpen && <OpenLinkButton url={url} className="flex-1" />}
      </div>
    </div>
  )
}
