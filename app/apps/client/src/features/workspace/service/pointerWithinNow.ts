import { type CollisionDetection, pointerWithin } from '@dnd-kit/core'

/**
 * The drop zones under the pointer, where they are now. dnd-kit keeps the
 * places it measured a moment ago, and the panels flow while one is dragged:
 * a quick drag would land in a zone that has already moved away.
 */
export const pointerWithinNow: CollisionDetection = (args) =>
  pointerWithin({
    ...args,
    droppableRects: new Map(
      args.droppableContainers.flatMap(({ id, node }) =>
        node.current ? [[id, node.current.getBoundingClientRect()]] : [],
      ),
    ),
  })
