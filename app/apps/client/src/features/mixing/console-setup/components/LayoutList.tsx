interface LayoutListProps {
  title: string
  items: Array<{ key: string; label: string; name: string; hint: string }>
}

/** A short list of the plan's buses, effects or groups: number, name, what it is. */
export function LayoutList({ title, items }: LayoutListProps) {
  if (!items.length) return null
  return (
    <section aria-label={title}>
      <h4 className="px-2 pb-1 text-xs text-fg-hint">{title}</h4>
      <ul className="text-sm">
        {items.map((i) => (
          <li
            key={i.key}
            className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-3 border-b border-line px-2 py-1.5 last:border-b-0 sm:grid-cols-[4.5rem_12rem_minmax(0,1fr)]"
          >
            <span className="tabular-nums text-fg-label">{i.label}</span>
            <span className="truncate text-fg">{i.name}</span>
            <span className="col-start-2 truncate text-xs text-fg-hint sm:col-start-3 sm:text-sm">
              {i.hint}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
