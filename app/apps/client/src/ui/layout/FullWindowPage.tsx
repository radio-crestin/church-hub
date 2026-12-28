import type { ReactNode } from 'react'

import { useSlot } from '~/features/kept-pages/hooks/useSlot'
import { useIsPhone } from '~/hooks/useIsPhone'
import { PhoneTopBarSlotContext } from './phone-top-bar'
import { PhoneTopBarSlot } from './phone-top-bar-slot'

/**
 * A page over the whole window, the app's bars too: the slide editors. On a
 * phone it has a top bar of its own, where its `PageHeader` is drawn.
 */
export function FullWindowPage({ children }: { children: ReactNode }) {
  const isPhone = useIsPhone()
  const [slot, slotRef] = useSlot()

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-app">
      {isPhone && <PhoneTopBarSlot ref={slotRef} />}
      <PhoneTopBarSlotContext.Provider value={isPhone ? slot : undefined}>
        <div className="min-h-0 flex-1">{children}</div>
      </PhoneTopBarSlotContext.Provider>
    </div>
  )
}
