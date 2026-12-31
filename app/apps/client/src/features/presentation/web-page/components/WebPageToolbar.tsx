import {
  ArrowLeft,
  Eye,
  Loader2,
  Lock,
  Minus,
  MousePointer2,
  Plus,
  RotateCw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SegmentedTabs } from '~/ui/tabs'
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
  const { id, zoom, muted, canGoBack } = page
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
      <WebPageAddress key={page.url} page={page} />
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
      <IconButton
        label={muted ? t('webPage.unmute') : t('webPage.mute')}
        pressed={muted}
        onClick={() => act.mutate({ id, action: 'mute', muted: !muted })}
      >
        {muted ? (
          <VolumeX size={18} strokeWidth={1.5} />
        ) : (
          <Volume2 size={18} strokeWidth={1.5} />
        )}
      </IconButton>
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

/** Where the page is; another address typed here goes there. */
function WebPageAddress({ page }: { page: OpenWebPage }) {
  const { t } = useTranslation('presentation')
  const { act } = useWebPageActions()
  const shown = page.url.replace(/^https?:\/\//, '').replace(/\/$/, '')
  const [address, setAddress] = useState(shown)
  return (
    <form
      className="flex h-9 min-w-40 flex-1 items-center gap-2 rounded-[10px] bg-field px-3 focus-within:ring-1 focus-within:ring-inset focus-within:ring-focus"
      onSubmit={(event) => {
        event.preventDefault()
        if (address.trim() && address !== shown) {
          act.mutate({ id: page.id, action: 'navigate', address })
        }
      }}
    >
      {act.isPending ? (
        <Loader2
          size={14}
          strokeWidth={1.75}
          className="shrink-0 animate-spin text-fg-label"
          aria-hidden
        />
      ) : (
        page.url.startsWith('https:') && (
          <Lock
            size={14}
            strokeWidth={1.75}
            className="shrink-0 text-fg-label"
            aria-hidden
          />
        )
      )}
      <input
        type="text"
        inputMode="url"
        value={address}
        aria-label={t('webPage.address')}
        data-testid="web-page-address"
        onChange={(event) => setAddress(event.target.value)}
        onFocus={(event) => event.target.select()}
        onBlur={() => setAddress(shown)}
        spellCheck={false}
        className="w-full min-w-0 bg-transparent text-sm text-fg-body outline-none"
      />
    </form>
  )
}

interface IconButtonProps {
  label: string
  onClick: () => void
  disabled?: boolean
  pressed?: boolean
  children: ReactNode
}

export function IconButton({
  label,
  onClick,
  disabled,
  pressed,
  children,
}: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-fg-label transition-colors hover:bg-hover hover:text-fg disabled:opacity-40 focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus ${pressed ? 'bg-selected text-fg' : ''}`}
    >
      {children}
    </button>
  )
}
