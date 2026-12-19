import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ConfirmModal } from '~/ui/modal'

/** X AIR Edit's Paste sections, in its order. */
export const PASTE_SECTIONS = [
  'config',
  'input',
  'gate',
  'eq',
  'comp',
  'sends',
] as const
export type PasteSection = (typeof PASTE_SECTIONS)[number]

interface PasteStripDialogProps {
  isOpen: boolean
  from: string
  to: string
  onPaste: (sections: PasteSection[]) => void
  onCancel: () => void
}

/** Which of the copied strip's settings to paste, X AIR Edit's way: a box per section. */
export function PasteStripDialog({
  isOpen,
  from,
  to,
  onPaste,
  onCancel,
}: PasteStripDialogProps) {
  const { t } = useTranslation('mixing')
  const [chosen, setChosen] = useState<Set<PasteSection>>(
    () => new Set(PASTE_SECTIONS),
  )
  const flip = (section: PasteSection) =>
    setChosen((current) => {
      const next = new Set(current)
      if (next.has(section)) next.delete(section)
      else next.add(section)
      return next
    })

  return (
    <ConfirmModal
      isOpen={isOpen}
      title={t('detail.copy.pasteTitle', { from, to })}
      message={t('detail.copy.pasteMessage', { from })}
      confirmLabel={t('detail.copy.paste')}
      onConfirm={() => onPaste(PASTE_SECTIONS.filter((s) => chosen.has(s)))}
      onCancel={onCancel}
      isLoading={chosen.size === 0}
      testId="mixing-paste-strip-dialog"
    >
      <div className="grid grid-cols-2 gap-1">
        {PASTE_SECTIONS.map((section) => (
          <label
            key={section}
            className="flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm text-fg hover:bg-hover md:min-h-9"
          >
            <input
              type="checkbox"
              checked={chosen.has(section)}
              onChange={() => flip(section)}
              data-testid={`mixing-paste-section-${section}`}
              className="h-4 w-4 accent-primary"
            />
            {t(`detail.copy.section.${section}`)}
          </label>
        ))}
      </div>
    </ConfirmModal>
  )
}
