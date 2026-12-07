import { LibraryBig } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SubmitToLibraryDialog } from '~/features/song-library/components/SubmitToLibraryDialog'
import { EMPTY_SONG_SELECTION } from '~/features/songs/components/SongSelectionPicker'
import { secondaryButton } from './buttonStyles'
import { SectionHeading } from './SectionHeading'

/** Sends songs picked here to the Church Hub Library, for every church. */
export function SubmitToLibrarySection() {
  const { t } = useTranslation('songLibrary')
  const [isOpen, setIsOpen] = useState(false)

  return (
    <section className="space-y-3" data-testid="submit-to-library-section">
      <SectionHeading
        title={t('submit.title')}
        description={t('submit.sectionDescription')}
      />
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className={secondaryButton}
      >
        <LibraryBig className="h-4 w-4" strokeWidth={1.5} />
        {t('submit.chooseSongs')}
      </button>
      {isOpen && (
        <SubmitToLibraryDialog
          isOpen
          onClose={() => setIsOpen(false)}
          initial={EMPTY_SONG_SELECTION}
        />
      )}
    </section>
  )
}
