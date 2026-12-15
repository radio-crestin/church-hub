import { RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { ConfirmModal } from '~/ui/modal'
import { InspectorPanel } from './InspectorPanel'
import type { LayerEditor } from '../../hooks/useLayerEditor'
import { useMixingMutation } from '../../hooks/useMixingMutation'
import { captureDefaultMix } from '../../service/captureDefaultMix'
import type { ConsoleKind, MixState, MixValue } from '../../types'
import { changeLabel } from '../../utils/changeLabel'
import { groupByStrip } from '../../utils/groupByStrip'
import { mixValueKey } from '../../utils/mixValueKey'
import { type EditRights, mayEditParam } from '../../utils/settingAccess'
import { settingValueText } from '../../utils/settingValueText'
import { targetLabel } from '../../utils/targetLabel'

interface ChangesInspectorProps {
  editor: LayerEditor
  mix: MixState
  consoleKind: ConsoleKind
  layerName: string
  rights: EditRights
  onClose: () => void
}

/** Everything the edited scene or song changes (or the default mix saves), by strip, each with Revert, and Revert all. */
export function ChangesInspector({
  editor,
  mix,
  consoleKind,
  layerName,
  rights,
  onClose,
}: ChangesInspectorProps) {
  const { t } = useTranslation('mixing')
  const [isConfirming, setIsConfirming] = useState(false)
  const kind = editor.isDefault ? 'saved' : 'changes'
  const text = (value: MixValue) => settingValueText(value, value.value, t)
  const inherited = (value: MixValue) =>
    editor.inherited.get(mixValueKey(value))
  const revertible = editor.values.filter((value) =>
    mayEditParam(value, rights),
  )
  const capture = useMixingMutation(captureDefaultMix)

  return (
    <InspectorPanel
      title={t(`scenes.${kind}Title`, { name: layerName })}
      subtitle={t(`scenes.${kind}Count`, { count: editor.values.length })}
      onClose={onClose}
      testId="mixing-changes-list"
      actions={
        revertible.length > 0 && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsConfirming(true)}
            data-testid="mixing-revert-all"
          >
            {t(`scenes.${kind}RevertAll`)}
          </Button>
        )
      }
    >
      {editor.values.length === 0 && (
        <p className="py-3 text-sm text-fg-hint">{t(`scenes.${kind}Empty`)}</p>
      )}
      {editor.isDefault && rights.canControl && (
        <div className="pt-1">
          <Button
            variant="secondary"
            size="sm"
            disabled={capture.isPending}
            onClick={() => capture.mutate(undefined)}
            data-testid="mixing-capture-default"
          >
            {t('scenes.capture')}
          </Button>
        </div>
      )}
      {groupByStrip(editor.values).map((group) => (
        <div key={group.id} className="pt-3">
          <p className="text-xs text-fg-hint">
            {targetLabel(group.target, mix, t)}
          </p>
          <ul className="divide-y divide-line">
            {group.values.map((value) => {
              const fallback = inherited(value)
              return (
                <li
                  key={mixValueKey(value)}
                  data-testid={`mixing-change-row-${mixValueKey(value)}`}
                  className="flex min-h-11 items-center gap-2 py-1"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-fg">
                      {value.target.kind === 'send'
                        ? `${targetLabel(value.target, mix, t)} · `
                        : ''}
                      {changeLabel(value, consoleKind, t)}
                    </p>
                    <p className="text-xs tabular-nums text-fg-label">
                      {text(value)}
                      {fallback && (
                        <span className="text-fg-hint">
                          {' · '}
                          {t('scenes.defaultIs', { value: text(fallback) })}
                        </span>
                      )}
                    </p>
                  </div>
                  {mayEditParam(value, rights) && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => editor.revert([value])}
                      aria-label={t('scenes.revertSetting', {
                        name: changeLabel(value, consoleKind, t),
                      })}
                      data-testid={`mixing-change-row-${mixValueKey(value)}-revert`}
                    >
                      <RotateCcw strokeWidth={1.75} className="h-3.5 w-3.5" />
                      {t(editor.isDefault ? 'scenes.remove' : 'scenes.revert')}
                    </Button>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      ))}
      <ConfirmModal
        isOpen={isConfirming}
        title={t(`scenes.${kind}RevertAllTitle`, { name: layerName })}
        message={t(`scenes.${kind}RevertAllMessage`, {
          count: revertible.length,
          name: layerName,
        })}
        confirmLabel={t(`scenes.${kind}RevertAll`)}
        variant="danger"
        testId="mixing-revert-all-confirm"
        onCancel={() => setIsConfirming(false)}
        onConfirm={() => {
          setIsConfirming(false)
          editor.revert(revertible)
        }}
      />
    </InspectorPanel>
  )
}
