import { useRef, useState } from 'react'
import type { PanelSize, useGroupRef } from 'react-resizable-panels'

import { withColumnSize } from '../service/withColumnSize'

/**
 * The hide/show button of the column holding a page's preview. Hiding it
 * hands its width to the columns on both sides; showing it brings it back
 * at the width it had (its default the first time, when it opened hidden).
 */
export function usePreviewColumnToggle(
  groupRef: ReturnType<typeof useGroupRef>,
  columnId: string | undefined,
  defaultSize: number,
) {
  const [collapsed, setCollapsed] = useState(false)
  const openSize = useRef(defaultSize)

  const onResize = (size: PanelSize) => setCollapsed(size.asPercentage === 0)

  const toggle = () => {
    const group = groupRef.current
    if (!group || !columnId) return
    const layout = group.getLayout()
    const size = layout[columnId] ?? 0
    if (size > 0) openSize.current = size
    group.setLayout(
      withColumnSize(layout, columnId, size > 0 ? 0 : openSize.current),
    )
  }

  return { collapsed, onResize, toggle }
}
