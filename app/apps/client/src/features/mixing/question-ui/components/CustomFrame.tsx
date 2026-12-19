import { useState } from 'react'

import { type CustomFrameProps, CustomUiFrame } from './CustomUiFrame'
import { CustomUiHeld } from './CustomUiHeld'
import { framesLeftLoading } from '../utils/framesLeftLoading'

/**
 * An agent-made component, or, when it froze the app last time (it never
 * finished loading), a card that loads it only on a tap. The frame mounts
 * only then, so nothing of it (its fetch, its render deadline) runs before.
 */
export default function CustomFrame(props: CustomFrameProps) {
  const [held, setHeld] = useState(() =>
    framesLeftLoading().includes(props.ui.hash),
  )
  if (held) {
    return <CustomUiHeld title={props.ui.title} onLoad={() => setHeld(false)} />
  }
  return <CustomUiFrame {...props} />
}
