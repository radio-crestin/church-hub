import type { Insert } from '../types'

/** A strip's inserts at a glance: one dot each, filled while it works, hollow while bypassed. */
export function InsertDots({ inserts }: { inserts: Insert[] }) {
  // The row stays when empty, so every strip's fader starts at the same height.
  return (
    <span
      className="flex h-1.5 justify-center gap-1"
      data-tooltip={inserts.map((insert) => insert.id).join(', ') || undefined}
    >
      {inserts.map((insert) => (
        <span
          key={insert.id}
          aria-hidden="true"
          className={`h-1.5 w-1.5 rounded-full ${
            insert.bypass
              ? 'shadow-[inset_0_0_0_1px_var(--color-line-strong)]'
              : 'bg-fg-label'
          }`}
        />
      ))}
    </span>
  )
}
