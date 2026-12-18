import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { Switch } from '~/ui/switch/Switch'
import { setWidePane, widePanes } from '../../hooks/usePaneLayout'
import { usePersistedStore } from '../../hooks/usePersistedStore'
import type { MixingPane } from '../../types'
import { MIXING_VIEWS } from '../../utils/isMixingView'
import { panesSetting } from '../../utils/mixingSettings'

const PANES: MixingPane[] = [
  'browser',
  'detail',
  'changes',
  'agent',
  'recordings',
]

/** Which panes open beside each view on a wide screen: a view per row, a pane per column. */
export function PanesTable() {
  const { t } = useTranslation('mixing')
  const id = useId()
  const [toggled] = usePersistedStore(panesSetting)

  return (
    <table className="mt-3 w-full max-w-lg text-sm">
      <thead>
        <tr className="text-left text-xs text-fg-hint">
          <th scope="col" className="py-2 pr-3 font-medium">
            {t('settings.panes.view')}
          </th>
          {PANES.map((pane) => (
            <th
              key={pane}
              id={`${id}-${pane}`}
              scope="col"
              className="w-20 py-2 text-center font-medium"
            >
              {t(`panes.${pane}`)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {MIXING_VIEWS.map((view) => {
          const open = widePanes(toggled, view)
          return (
            <tr key={view} className="border-t border-line">
              <th
                id={`${id}-${view}`}
                scope="row"
                className="py-2.5 pr-3 text-left font-medium text-fg"
              >
                {t(`views.${view}`)}
              </th>
              {PANES.map((pane) => (
                <td key={pane} className="py-2.5 text-center">
                  <Switch
                    checked={open[pane]}
                    onCheckedChange={(next) => setWidePane(view, pane, next)}
                    aria-labelledby={`${id}-${view} ${id}-${pane}`}
                    data-testid={`mixing-setting-pane-${view}-${pane}`}
                    // A 44px hit area on a phone, around the same small switch.
                    className="max-md:before:absolute max-md:before:-inset-3 max-md:before:content-['']"
                  />
                </td>
              ))}
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
