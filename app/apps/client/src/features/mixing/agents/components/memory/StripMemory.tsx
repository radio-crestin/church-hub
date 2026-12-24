import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import type { MemoryRow } from '../../memoryTypes'
import { memoryAuthorText } from '../../utils/memoryAuthorText'

interface StripMemoryProps {
  /** The strip's name as the console shows it ("Lead Vox"). */
  name: string
  rows: MemoryRow[]
}

/** What the console's memory says about a strip, and the way to all of it in Settings › Mixing › Agent memory. */
export function StripMemory({ name, rows }: StripMemoryProps) {
  const { t } = useTranslation('mixing')
  return (
    <section
      data-testid="mixing-memory-strip"
      className="flex flex-col items-start gap-3"
    >
      {rows.length === 0 ? (
        <p className="text-sm text-fg-hint">
          {t('agents.memory.nothingOnStrip', { name })}
        </p>
      ) : (
        <ul className="flex w-full flex-col gap-3">
          {rows.map((row) => (
            <li key={row.id} data-testid={`mixing-memory-strip-row-${row.id}`}>
              <p className="break-words text-sm text-fg">{row.text}</p>
              <p className="text-xs text-fg-hint">
                <span className="tabular-nums">{row.date}</span>
                {` · ${memoryAuthorText(row, t)}`}
              </p>
            </li>
          ))}
        </ul>
      )}
      <Link
        to="/settings/mixing/memory"
        data-testid="mixing-memory-strip-open"
        className="-mx-2 flex h-8 items-center rounded-lg px-2 text-sm text-fg-label hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-11"
      >
        {t('agents.memory.openAll')}
      </Link>
    </section>
  )
}
