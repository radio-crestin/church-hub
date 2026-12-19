import { ChevronLeft, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { LocalPageFrame } from './LocalPageFrame'
import { PageFrame } from './PageFrame'
import { PageRow } from './PageRow'
import { useMixingTool } from '../../hooks/useMixingTool'
import { useMixingToolAction } from '../../hooks/useMixingToolAction'
import type { AgentPage } from '../../types'

interface PagesPanelProps {
  canControl: boolean
}

/**
 * The pages agents made: a list, and one page open full size. A page an
 * agent shows (page_show, page_open) opens by itself while this is open.
 */
export function PagesPanel({ canControl }: PagesPanelProps) {
  const { t } = useTranslation('mixing')
  const pages = useMixingTool<AgentPage[]>('pages', 'page_list', { limit: 100 })
  const remove = useMixingToolAction<{ id: string }>('pages', 'app_page_delete')
  const [openId, setOpenId] = useState<string | null>(null)
  const openedAt = useRef(Date.now())

  const shown = pages.data?.reduce<AgentPage | null>(
    (newest, page) =>
      (page.shownAt ?? 0) > (newest?.shownAt ?? 0) ? page : newest,
    null,
  )
  const shownId = shown?.id
  const shownAt = shown?.shownAt ?? 0
  useEffect(() => {
    if (shownId && shownAt > openedAt.current) {
      openedAt.current = shownAt
      setOpenId(shownId)
    }
  }, [shownId, shownAt])

  const open = pages.data?.find((page) => page.id === openId)
  if (openId && open) {
    return (
      <div
        className="flex h-full min-h-[24rem] flex-col gap-2"
        data-testid="mixing-page-open"
      >
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setOpenId(null)}
            aria-label={t('agents.pages.back')}
            data-testid="mixing-page-back"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-fg-label hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-11 max-md:w-11"
          >
            <ChevronLeft
              aria-hidden="true"
              strokeWidth={1.5}
              className="h-4 w-4"
            />
          </button>
          <h3 className="min-w-0 flex-1 truncate text-sm font-medium text-fg">
            {open.title}
          </h3>
          {canControl && (
            <button
              type="button"
              onClick={() => {
                remove.mutate({ id: open.id })
                setOpenId(null)
              }}
              aria-label={t('agents.pages.delete')}
              data-testid="mixing-page-delete"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-fg-label hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-11 max-md:w-11"
            >
              <Trash2
                aria-hidden="true"
                strokeWidth={1.5}
                className="h-4 w-4"
              />
            </button>
          )}
        </div>
        {open.path ? (
          <LocalPageFrame page={{ ...open, path: open.path }} />
        ) : (
          <PageFrame id={open.id} />
        )}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-2" data-testid="mixing-pages">
      <p className="text-sm text-fg-hint">{t('agents.pages.hint')}</p>
      {pages.data?.length === 0 && (
        <p className="text-sm text-fg-hint" data-testid="mixing-pages-empty">
          {t('agents.pages.empty')}
        </p>
      )}
      <ul className="flex flex-col">
        {pages.data?.map((page) => (
          <PageRow key={page.id} page={page} onOpen={setOpenId} />
        ))}
      </ul>
    </div>
  )
}
