import { useLayoutEffect, useRef } from 'react'

import { ShowOnScreensButton } from './ShowOnScreensButton'
import type { OpenWebPage } from '../types'
import { glideHere } from '../utils/glide'

/** Show while the page is set up, out of its way: it glides here from the middle of it. */
export function CornerShowButton(props: {
  page: OpenWebPage
  className: string
}) {
  const ref = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    if (ref.current) glideHere(ref.current)
  }, [])
  return <ShowOnScreensButton ref={ref} {...props} />
}
