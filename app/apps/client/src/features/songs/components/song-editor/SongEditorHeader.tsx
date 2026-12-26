import { Loader2, Trash2, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useIsPhone } from '~/hooks/useIsPhone'
import { Button, HeaderIconButton } from '~/ui/button'
import { PHONE_BAR_WORD } from '~/ui/layout/phone-bar-label'
import { ActionMenu } from '~/ui/menu'
import { PageHeader } from '~/ui/page'

interface SongEditorHeaderProps {
  /** The song's title, or what is done here; null while the song loads. */
  title: string | null
  /** Asks to delete the song; none for a new one. */
  onDelete?: () => void
  canDelete: boolean
  onCancel: () => void
  onSave: () => void
  isSaving: boolean
}

/**
 * The song editor's bar: Delete, Cancel and Save. In a phone's top bar Cancel
 * is an X where Back would be (it leaves without saving), and Delete is under
 * the ⋯ menu.
 */
export function SongEditorHeader({
  title,
  onDelete,
  canDelete,
  onCancel,
  onSave,
  isSaving,
}: SongEditorHeaderProps) {
  const { t } = useTranslation(['songs', 'common'])
  const isPhone = useIsPhone()

  if (isPhone) {
    return (
      <PageHeader
        back={
          <HeaderIconButton
            label={t('common:buttons.cancel')}
            onClick={onCancel}
            disabled={isSaving}
            data-testid="song-editor-cancel"
          >
            <X size={22} strokeWidth={1.6} className="text-fg" />
          </HeaderIconButton>
        }
        title={title}
        actions={
          <>
            {onDelete && (
              <ActionMenu
                items={[
                  {
                    id: 'delete',
                    label: t('songs:actions.delete'),
                    icon: <Trash2 strokeWidth={1.5} />,
                    onSelect: onDelete,
                    disabled: !canDelete,
                    testId: 'song-editor-delete',
                  },
                ]}
                label={t('common:actionsMenu.trigger')}
                testId="song-editor-actions-menu"
              />
            )}
            <Button
              onClick={onSave}
              disabled={isSaving}
              data-testid="song-editor-save"
            >
              {isSaving && <Loader2 className="animate-spin" />}
              <span className={PHONE_BAR_WORD}>{t('common:buttons.save')}</span>
            </Button>
          </>
        }
      />
    )
  }
  return (
    <header
      data-testid="song-editor-header"
      className="sticky top-0 z-20 -mx-6 -mt-3 flex shrink-0 items-center gap-2 bg-app px-6 pt-3 pb-2 lg:static lg:m-0 lg:p-0"
    >
      <h1
        data-testid="song-editor-title"
        className="min-w-0 flex-1 truncate text-xl font-bold text-fg lg:text-2xl"
      >
        {title ?? (
          <span className="inline-block h-7 w-48 animate-pulse rounded bg-field" />
        )}
      </h1>
      {onDelete && (
        <button
          type="button"
          onClick={onDelete}
          disabled={!canDelete}
          data-testid="song-editor-delete"
          aria-label={t('songs:actions.delete')}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-fg-label transition-colors hover:bg-hover hover:text-fg disabled:opacity-50"
        >
          <Trash2 size={16} strokeWidth={1.5} />
        </button>
      )}
      <button
        type="button"
        onClick={onCancel}
        disabled={isSaving}
        data-testid="song-editor-cancel"
        className="inline-flex h-8 shrink-0 items-center rounded-lg bg-raised px-3 text-sm font-medium text-fg shadow-[inset_0_0_0_1px_var(--color-line)] transition-colors hover:bg-hover disabled:opacity-50"
      >
        {t('common:buttons.cancel')}
      </button>
      <button
        type="button"
        onClick={onSave}
        disabled={isSaving}
        data-testid="song-editor-save"
        data-tooltip={`${t('common:buttons.save')} (Ctrl+S)`}
        className="inline-flex h-8 shrink-0 items-center gap-2 rounded-lg bg-primary px-3 text-sm font-medium text-white transition-colors hover:bg-primary/90 disabled:opacity-50"
      >
        {isSaving && <Loader2 size={16} className="animate-spin" />}
        {t('common:buttons.save')}
      </button>
    </header>
  )
}
