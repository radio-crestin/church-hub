import { Loader2 } from 'lucide-react'

import { LINK_FIELD } from './linkFieldClass'

/** Where the link will be: it is waited for (`isComing`), or none can come. */
export function LinkFieldPlaceholder({
  isComing,
  children,
}: {
  isComing: boolean
  children: string
}) {
  return (
    <p
      data-link
      data-testid={isComing ? 'link-loading' : 'link-none'}
      className={`${LINK_FIELD} text-fg-label`}
    >
      {isComing && (
        <Loader2
          className="size-4 shrink-0 animate-spin motion-reduce:animate-none"
          aria-hidden
        />
      )}
      <span className="truncate">{children}</span>
    </p>
  )
}
