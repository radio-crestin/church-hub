import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { useMemory } from '../../hooks/useMemory'
import { memoryAuthorText } from '../../utils/memoryAuthorText'
import { rowMentions } from '../../utils/rowMentions'

interface StripMemoryProps {
  /** The strip's name as the console shows it ("Lead Vox"). */
  name: string
}

/** In the Detail pane: what the console's memory says about this strip, and the way to all of it in Setup › Memory. */
export function StripMemory({ name }: StripMemoryProps) {
  const { t } = useTranslation('mixing')
  const memory = useMemory('device')
  const rows =
    memory.data?.rows.filter(
      (row) => row.section !== 'history' && rowMentions(row.text, name),
    ) ?? []

  return (
    <section data-testid="mixing-memory-strip" className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <h3 className="min-w-0 flex-1 text-sm font-medium text-fg">
          {t('agents.memory.title')}
        </h3>
        <Link
          to="/mixing"
          search={{ view: 'setup', section: 'memory' }}
          data-testid="mixing-memory-strip-open"
          className="flex h-8 items-center rounded-lg px-2 text-xs text-fg-label hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-11"
        >
          {t('agents.memory.openAll')}
        </Link>
      </div>
      {rows.length === 0 ? (
        <p className="text-xs text-fg-hint">
          {t('agents.memory.nothingOnStrip', { name })}
        </p>
      ) : (
        <ul className="flex flex-col gap-1.5">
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
    </section>
  )
}
