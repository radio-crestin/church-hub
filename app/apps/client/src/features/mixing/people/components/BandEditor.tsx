import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { BandForm } from './BandForm'
import { BandMembers } from './BandMembers'
import { BandSongs } from './BandSongs'
import { EditorPanel } from './EditorPanel'
import { RemoveConfirm } from './RemoveConfirm'
import { SubjectNotes } from './SubjectNotes'
import { useMixingToolAction } from '../../agents/hooks/useMixingToolAction'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import type { Band } from '../types'

interface BandEditorProps {
  /** null adds a band. */
  band: Band | null
  bands: Band[]
  onOpen: (bandId: string) => void
  onClose: () => void
}

/** An open band: its sound, members and songs, then the sound notes about it and its songs. */
export function BandEditor({ band, bands, onOpen, onClose }: BandEditorProps) {
  const { t } = useTranslation('mixing')
  const { canSetup } = useMixingConsole()
  const [confirming, setConfirming] = useState(false)
  const remove = useMixingToolAction<{ bandId: string; confirm: true }>(
    'performers',
    'band_remove',
  )

  return (
    <div className="flex flex-col gap-3">
      <EditorPanel>
        <h3 className="mb-4 text-base font-semibold text-fg">
          {band?.name ?? t('people.band.new')}
        </h3>
        <BandForm
          key={band?.id ?? 'new'}
          band={band}
          canEdit={canSetup}
          onSaved={(saved) => onOpen(saved.id)}
          onClose={onClose}
          onRemove={band ? () => setConfirming(true) : undefined}
        />
        {remove.error && (
          <p className="pt-2 text-sm text-fg" role="alert">
            {remove.error.message}
          </p>
        )}
      </EditorPanel>
      {band && (
        <>
          <EditorPanel>
            <BandMembers band={band} bands={bands} canEdit={canSetup} />
          </EditorPanel>
          <EditorPanel>
            <BandSongs band={band} canEdit={canSetup} />
          </EditorPanel>
          <EditorPanel>
            <SubjectNotes
              subject={{ bandId: band.id }}
              name={band.name}
              testId="mixing-band-notes"
            />
          </EditorPanel>
          <RemoveConfirm
            name={confirming ? band.name : null}
            message={t('people.removeBand')}
            removing={remove.isPending}
            onCancel={() => setConfirming(false)}
            onConfirm={() =>
              remove.mutate(
                { bandId: band.id, confirm: true },
                {
                  onSuccess: onClose,
                  onSettled: () => setConfirming(false),
                },
              )
            }
            testId="mixing-band-remove-confirm"
          />
        </>
      )}
    </div>
  )
}
