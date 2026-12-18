import { ChevronRight } from 'lucide-react'
import { type ReactNode, useState } from 'react'

interface MemoryRowGroupProps {
  title: string
  count: number
  /** Open at first (Pinned, Observations); History opens on a click. */
  defaultOpen: boolean
  /** Under the rows: the Add field. */
  footer?: ReactNode
  empty: string
  children: ReactNode
  testId: string
}

/** A memory's row section: its heading with the count, folding open and shut. */
export function MemoryRowGroup({
  title,
  count,
  defaultOpen,
  footer,
  empty,
  children,
  testId,
}: MemoryRowGroupProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen)
  return (
    <section data-testid={testId} className="border-t border-line pt-2">
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
        data-testid={`${testId}-toggle`}
        className="-mx-1 flex h-8 w-[calc(100%+0.5rem)] items-center gap-1.5 rounded-lg px-1 text-left text-sm font-medium text-fg hover:bg-hover focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-11"
      >
        <ChevronRight
          aria-hidden="true"
          strokeWidth={1.5}
          className={`h-4 w-4 shrink-0 text-fg-label ${isOpen ? 'rotate-90' : ''}`}
        />
        {title}
        <span className="text-xs font-normal tabular-nums text-fg-hint">
          {count}
        </span>
      </button>
      {isOpen && (
        <div className="pb-2 pl-5">
          {count === 0 ? (
            <p className="py-1 text-sm text-fg-hint">{empty}</p>
          ) : (
            <ul className="divide-y divide-line">{children}</ul>
          )}
          {footer && <div className="pt-2">{footer}</div>}
        </div>
      )}
    </section>
  )
}
