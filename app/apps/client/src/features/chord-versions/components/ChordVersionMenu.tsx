import type { LucideIcon } from 'lucide-react'
import { Check, Pencil, Plus, Star, Trash2, Type } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { ChordVersion } from '../types'

export type ChordVersionAction =
  | 'new'
  | 'edit'
  | 'rename'
  | 'delete'
  | 'makeDefault'

interface ChordVersionMenuProps {
  versions: ChordVersion[]
  current: ChordVersion | null
  userId: number
  canMakeDefault: boolean
  onChoose: (id: number | null) => void
  onAction: (action: ChordVersionAction) => void
}

const ROW =
  'flex min-h-11 md:min-h-8 w-full items-center gap-2 rounded-lg px-2 text-left text-sm transition-colors hover:bg-hover focus-visible:outline-none focus-visible:bg-hover focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus'

function ChoiceRow({
  label,
  hint,
  isCurrent,
  testId,
  onClick,
}: {
  label: string
  hint: string
  isCurrent: boolean
  testId: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      role="menuitemradio"
      aria-checked={isCurrent}
      data-testid={testId}
      onClick={onClick}
      className={`${ROW} ${isCurrent ? 'text-fg' : 'text-fg-body'}`}
    >
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className="shrink-0 text-xs text-fg-hint">{hint}</span>
      <Check
        size={16}
        strokeWidth={1.75}
        aria-hidden
        className={`shrink-0 text-primary ${isCurrent ? '' : 'invisible'}`}
      />
    </button>
  )
}

function ActionRow({
  icon: Icon,
  label,
  testId,
  danger,
  onClick,
}: {
  icon: LucideIcon
  label: string
  testId: string
  danger?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      role="menuitem"
      data-testid={testId}
      onClick={onClick}
      className={`${ROW} ${danger ? 'text-danger' : 'text-fg-body'}`}
    >
      <Icon size={16} strokeWidth={1.5} aria-hidden className="shrink-0" />
      <span className="min-w-0 flex-1 truncate">{label}</span>
    </button>
  )
}

/**
 * The chords one can see for a song: its default ones and every version,
 * then what can be done with the one picked (its owner's actions, and
 * making it the default for song editors).
 */
export function ChordVersionMenu({
  versions,
  current,
  userId,
  canMakeDefault,
  onChoose,
  onAction,
}: ChordVersionMenuProps) {
  const { t } = useTranslation('songs')
  const isOwn = current?.ownerUserId === userId

  return (
    <>
      <p className="px-2 pt-1 pb-1.5 text-xs text-fg-hint">
        {t('chordVersions.label')}
      </p>
      <ChoiceRow
        label={t('chordVersions.default')}
        hint={t('chordVersions.defaultHint')}
        isCurrent={current === null}
        testId="chord-version-option-default"
        onClick={() => onChoose(null)}
      />
      {versions.map((version) => (
        <ChoiceRow
          key={version.id}
          label={version.name}
          hint={
            version.ownerUserId === userId
              ? t('chordVersions.yours')
              : t('chordVersions.by', { name: version.ownerName })
          }
          isCurrent={current?.id === version.id}
          testId={`chord-version-option-${version.id}`}
          onClick={() => onChoose(version.id)}
        />
      ))}
      <div className="my-1 h-px bg-line" aria-hidden />
      <ActionRow
        icon={Plus}
        label={t('chordVersions.new')}
        testId="chord-version-new"
        onClick={() => onAction('new')}
      />
      {isOwn && (
        <>
          <ActionRow
            icon={Pencil}
            label={t('chordVersions.edit')}
            testId="chord-version-edit"
            onClick={() => onAction('edit')}
          />
          <ActionRow
            icon={Type}
            label={t('chordVersions.rename')}
            testId="chord-version-rename"
            onClick={() => onAction('rename')}
          />
        </>
      )}
      {current && canMakeDefault && (
        <ActionRow
          icon={Star}
          label={t('chordVersions.makeDefault')}
          testId="chord-version-make-default"
          onClick={() => onAction('makeDefault')}
        />
      )}
      {isOwn && (
        <ActionRow
          icon={Trash2}
          label={t('chordVersions.delete')}
          testId="chord-version-delete"
          danger
          onClick={() => onAction('delete')}
        />
      )}
    </>
  )
}
