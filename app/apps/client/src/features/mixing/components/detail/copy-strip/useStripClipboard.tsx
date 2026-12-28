import type { ReactNode } from 'react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { type PasteSection, PasteStripDialog } from './PasteStripDialog'
import { copyStrip, useCopiedStrip } from './stripClipboardStore'
import { useMixingConsole } from '../../../hooks/useMixingConsole'
import { useMixingMutation } from '../../../hooks/useMixingMutation'
import { useMixSelection } from '../../../hooks/useMixSelection'
import { mixingRequest } from '../../../service/mixingRequest'
import { mixTargetKey } from '../../../utils/mixValueKey'
import { targetLabel } from '../../../utils/targetLabel'

interface ClipboardAction {
  /** What it does now, or why it can't. */
  info: string
  disabled: boolean
  run: () => void
}

/**
 * X AIR Edit's Copy and Paste for the selected strip: Copy remembers it,
 * Paste asks which sections of the copied strip go onto this one (same
 * kind), as one change with one Undo (mixing_copy_strip). `dialog` is that
 * question, drawn by whoever offers Paste.
 */
export function useStripClipboard(): {
  copy: ClipboardAction
  paste: ClipboardAction
  dialog: ReactNode
} {
  const { t } = useTranslation('mixing')
  const { showToast } = useToast()
  const { mix, isConnected, canControl } = useMixingConsole()
  const { selected } = useMixSelection()
  const copied = useCopiedStrip()
  const [asking, setAsking] = useState(false)
  // A DCA has no processing to copy.
  const target = selected && selected.kind !== 'dca' ? selected : null
  const key = target ? mixTargetKey(target) : ''
  const name = target ? targetLabel(target, mix, t) : ''
  const fits =
    target !== null &&
    copied !== null &&
    copied.target.kind === target.kind &&
    mixTargetKey(copied.target) !== key
  const canPaste = fits && isConnected && canControl
  const paste = useMixingMutation((sections: PasteSection[]) =>
    mixingRequest('tools/mixing_copy_strip', {
      from: copied ? mixTargetKey(copied.target) : '',
      to: key,
      sections,
    }),
  )

  return {
    copy: {
      info: target
        ? t('detail.copy.copyInfo', { name })
        : t('detail.copy.selectFirst'),
      disabled: !target,
      run: () => {
        if (!target) return
        copyStrip({ target, name })
        showToast(t('detail.copy.copied', { name }), 'success')
      },
    },
    paste: {
      info: fits
        ? t('detail.copy.pasteInfo', { name: copied.name, to: name })
        : t('detail.copy.pasteNothing'),
      disabled: !canPaste,
      run: () => setAsking(true),
    },
    dialog: (
      <PasteStripDialog
        isOpen={asking && canPaste}
        from={copied?.name ?? ''}
        to={name}
        onPaste={(sections) => {
          paste.mutate(sections)
          setAsking(false)
        }}
        onCancel={() => setAsking(false)}
      />
    ),
  }
}
