import { Ellipsis } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useIsPhone } from '~/hooks/useIsPhone'
import { ActionMenu } from '~/ui/menu'
import { BarMark } from './BarMark'
import {
  type MixingMenuOptions,
  useMixingMenuItems,
} from './useMixingMenuItems'
import { useAgentIsMixing } from '../../hooks/useAgentIsMixing'
import { useStripClipboard } from '../detail/copy-strip/useStripClipboard'

/** More: what is needed now and then in Mixer, each by its name, and what the bar has no room for. */
export function MixingMenu(options: MixingMenuOptions) {
  const { t } = useTranslation(['mixing', 'common'])
  const isPhone = useIsPhone()
  const agentIsMixing = useAgentIsMixing()
  const clipboard = useStripClipboard()
  const items = useMixingMenuItems(options, clipboard)
  const { showsStrips, inBar } = options

  return (
    <>
      <ActionMenu
        items={items}
        label={isPhone ? t('common:actionsMenu.trigger') : t('bar.more')}
        testId="mixing-actions-menu"
      >
        {!isPhone && (
          <>
            <Ellipsis
              aria-hidden="true"
              strokeWidth={1.5}
              className="h-4 w-4"
            />
            <span className="relative">
              {t('bar.more')}
              {/* Where Agent, which has the dot, is in here. */}
              {agentIsMixing && !inBar?.agent && (
                <BarMark className="bg-fg" testId="mixing-agent-mark" />
              )}
            </span>
          </>
        )}
      </ActionMenu>
      {showsStrips && !inBar?.clipboard && clipboard.dialog}
    </>
  )
}
