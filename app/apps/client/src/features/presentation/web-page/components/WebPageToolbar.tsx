import {
  ArrowLeft,
  Eye,
  Minus,
  MousePointer2,
  Plus,
  RotateCw,
  X,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { SegmentedTabs } from '~/ui/tabs'
import { WebPageAddress } from './WebPageAddress'
import { WebPageSound } from './WebPageSound'
import { useWebPageActions } from '../hooks/useWebPageActions'
import { SectionButton } from '../section/components/SectionButton'
import type { SectionDraft } from '../section/hooks/useSectionDraft'
import type { OpenWebPage } from '../types'
import { nextZoom, previousZoom } from '../utils/zoomSteps'

interface WebPageToolbarProps {
  draft: SectionDraft
  page: OpenWebPage
  canControl: boolean
  onControlChange: (canControl: boolean) => void
}

/** What a browser has above a page: back, reload, its address, its size, its sound. */
export function WebPageToolbar({
  draft,
  page,
  canControl,
  onControlChange,
}: WebPageToolbarProps) {
  const { t } = useTranslation('presentation')
  const { act } = useWebPageActions()
  const { id, zoom, canGoBack } = page
  return (
    <div
      data-testid="web-page-toolbar"
      className="flex flex-wrap items-center gap-2 pb-3"
    >
      <IconButton
        label={t('webPage.back')}
        disabled={!canGoBack}
        onClick={() => act.mutate({ id, action: 'back' })}
      >
        <ArrowLeft size={18} strokeWidth={1.5} />
      </IconButton>
      <IconButton
        label={t('webPage.reload')}
        onClick={() => act.mutate({ id, action: 'reload' })}
      >
        <RotateCw size={18} strokeWidth={1.5} />
      </IconButton>
      <WebPageAddress key={`address-${id}`} page={page} />
      <div className="flex h-9 items-center rounded-lg bg-field">
        <IconButton
          label={t('webPage.smaller')}
          onClick={() =>
            act.mutate({ id, action: 'zoom', percent: previousZoom(zoom) })
          }
        >
          <Minus size={16} strokeWidth={1.5} />
        </IconButton>
        <span className="w-11 text-center text-sm tabular-nums text-fg-body">
          {zoom}%
        </span>
        <IconButton
          label={t('webPage.larger')}
          onClick={() =>
            act.mutate({ id, action: 'zoom', percent: nextZoom(zoom) })
          }
        >
          <Plus size={16} strokeWidth={1.5} />
        </IconButton>
      </div>
      <WebPageSound
        key={id}
        page={page}
        iconSize={18}
        className="flex items-center rounded-lg touch:bg-field"
        buttonClassName={`${ICON_BUTTON} aria-pressed:bg-selected aria-pressed:text-fg`}
      />
      <SectionButton
        draft={draft}
        hasSection={page.section !== null}
        disabled={page.status !== 'ready'}
      />
      <SegmentedTabs
        testIdPrefix="web-page-mode"
        activeId={canControl ? 'control' : 'view'}
        onChange={(mode) => onControlChange(mode === 'control')}
        tabs={[
          { id: 'control', title: t('webPage.control'), icon: MousePointer2 },
          { id: 'view', title: t('webPage.viewOnly'), icon: Eye },
        ]}
      />
      <IconButton
        label={t('webPage.close')}
        onClick={() => act.mutate({ id, action: 'close' })}
      >
        <X size={18} strokeWidth={1.5} />
      </IconButton>
    </div>
  )
}

const ICON_BUTTON =
  'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-fg-label transition-colors hover:bg-hover hover:text-fg disabled:opacity-40 focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus'

interface IconButtonProps {
  label: string
  onClick: () => void
  disabled?: boolean
  children: ReactNode
}

export function IconButton({
  label,
  onClick,
  disabled,
  children,
}: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={ICON_BUTTON}
    >
      {children}
    </button>
  )
}
