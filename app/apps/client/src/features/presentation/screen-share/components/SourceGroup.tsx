import { AppWindow, Monitor } from 'lucide-react'

import { SourceThumbnail } from './SourceThumbnail'
import type { CaptureSource } from '../service/nativeCapture'

interface SourceGroupProps {
  title: string
  sources: CaptureSource[]
  /** Each source's preview by id: missing while it is being captured. */
  thumbnails: Record<string, string | null>
  onPick: (sourceId: string) => void
}

/** One section of the picker (Screens or Windows): a grid of sources. */
export function SourceGroup({
  title,
  sources,
  thumbnails,
  onPick,
}: SourceGroupProps) {
  if (sources.length === 0) return null
  return (
    <section>
      <h3 className="mb-2 text-sm font-medium text-fg-label">{title}</h3>
      <ul className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
        {sources.map((source) => (
          <li key={source.id}>
            <button
              type="button"
              onClick={() => onPick(source.id)}
              data-source-id={source.id}
              className="w-full text-left rounded-lg border border-line hover:border-line-strong focus-visible:outline-2 focus-visible:outline-focus overflow-hidden bg-panel"
            >
              <SourceThumbnail url={thumbnails[source.id]} />
              <div className="flex items-center gap-2 p-2 min-w-0">
                {source.kind === 'monitor' ? (
                  <Monitor
                    size={16}
                    strokeWidth={1.5}
                    className="shrink-0 text-fg-label"
                  />
                ) : (
                  <AppWindow
                    size={16}
                    strokeWidth={1.5}
                    className="shrink-0 text-fg-label"
                  />
                )}
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-fg">
                    {source.name}
                  </div>
                  <div className="truncate text-xs text-fg-hint">
                    {source.appName ?? `${source.width}×${source.height}`}
                  </div>
                </div>
              </div>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
