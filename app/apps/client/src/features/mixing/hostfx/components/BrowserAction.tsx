import type { ButtonHTMLAttributes } from 'react'

/** A text action under the browser's plug-ins (allow, scan, install, manage): a full-width blue line. */
export function BrowserAction(props: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...props}
      className="mt-1 flex h-8 w-full items-center rounded-lg px-2 text-left text-sm text-primary dark:text-focus hover:bg-hover focus:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:opacity-50 max-lg:h-11"
    />
  )
}
