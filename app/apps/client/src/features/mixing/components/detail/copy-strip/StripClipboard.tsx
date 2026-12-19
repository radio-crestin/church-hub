import { ClipboardPaste, Copy } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { type PasteSection, PasteStripDialog } from './PasteStripDialog'
import { copyStrip, useCopiedStrip } from './stripClipboardStore'
import { useInfo } from '../../../hooks/useInfoLine'
import { useMixingMutation } from '../../../hooks/useMixingMutation'
import { mixingRequest } from '../../../service/mixingRequest'
import type { StripTarget } from '../../../types'
import { mixTargetKey } from '../../../utils/mixValueKey'

interface StripClipboardProps {
  target: StripTarget
  name: string
  disabled?: boolean
}

const BUTTON =
  'flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-fg-label hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50 [@media(pointer:coarse)]:h-11'

/**
 * X AIR Edit's Copy and Paste for the selected strip: Copy remembers it,
 * Paste puts the copied strip's chosen sections onto this one (same kind),
 * as one change with one Undo (mixing_copy_strip).
 */
export function StripClipboard({
  target,
  name,
  disabled,
}: StripClipboardProps) {
  const { t } = useTranslation('mixing')
  const { showToast } = useToast()
  const copied = useCopiedStrip()
  const [asking, setAsking] = useState(false)
  const key = mixTargetKey(target)
  const canPaste =
    copied !== null &&
    copied.target.kind === target.kind &&
    mixTargetKey(copied.target) !== key
  const copyInfo = useInfo(t('detail.copy.copyInfo'))
  const pasteInfo = useInfo(
    canPaste
      ? t('detail.copy.pasteInfo', { name: copied?.name ?? '' })
      : t('detail.copy.pasteNothing'),
  )
  const paste = useMixingMutation((sections: PasteSection[]) =>
    mixingRequest('tools/mixing_copy_strip', {
      from: copied ? mixTargetKey(copied.target) : '',
      to: key,
      sections,
    }),
  )

  return (
    <div className="flex items-center justify-end gap-1">
      <button
        type="button"
        className={BUTTON}
        onClick={() => {
          copyStrip({ target, name })
          showToast(t('detail.copy.copied', { name }), 'success')
        }}
        data-testid="mixing-detail-copy"
        {...copyInfo}
      >
        <Copy size={14} strokeWidth={1.5} />
        {t('detail.copy.copy')}
      </button>
      <button
        type="button"
        className={BUTTON}
        disabled={disabled || !canPaste}
        onClick={() => setAsking(true)}
        data-testid="mixing-detail-paste"
        {...pasteInfo}
      >
        <ClipboardPaste size={14} strokeWidth={1.5} />
        {t('detail.copy.paste')}
      </button>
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
    </div>
  )
}
