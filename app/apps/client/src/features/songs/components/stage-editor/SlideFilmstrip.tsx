import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type {
  ScreenBackgroundConfig,
  ScreenWithConfigs,
} from '~/features/presentation'
import { SlideThumbnail } from './SlideThumbnail'
import type { LocalSlide } from '../../types'

interface SlideFilmstripProps {
  screen: ScreenWithConfigs
  songId: number
  title: string
  keyLine: string | null
  /** The song's own background, drawn as the projection would. */
  background: ScreenBackgroundConfig | null
  /** Plain black instead of any background (the song page's toggle). */
  hideBackground?: boolean
  slides: LocalSlide[]
  activeIndex: number
  presentedSlideId?: number | null
  onSelect: (index: number) => void
  onReorder: (event: DragEndEvent) => void
  onClone: (slide: LocalSlide) => void
  onDelete: (slide: LocalSlide) => void
  onAdd: () => void
  /** Project a slide to the screen by index, without moving the editor. */
  onProject?: (index: number) => void
  /** What opens a slide's right-click menu, by index. */
  menuTriggerProps?: (
    index: number,
  ) => React.ButtonHTMLAttributes<HTMLButtonElement>
}

/**
 * Vertical filmstrip of slide thumbnails (PowerPoint-style). Supports
 * drag-to-reorder, select, clone, delete and add.
 */
export function SlideFilmstrip({
  screen,
  songId,
  title,
  keyLine,
  background,
  hideBackground,
  slides,
  activeIndex,
  presentedSlideId,
  onSelect,
  onReorder,
  onClone,
  onDelete,
  onAdd,
  onProject,
  menuTriggerProps,
}: SlideFilmstripProps) {
  const { t } = useTranslation('songs')

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  )

  return (
    <div className="flex flex-col gap-3">
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={onReorder}
      >
        <SortableContext
          items={slides.map((s) => s.id)}
          strategy={verticalListSortingStrategy}
        >
          <div className="flex flex-col gap-3">
            {slides.map((slide, index) => (
              <SlideThumbnail
                key={slide.id}
                screen={screen}
                songId={songId}
                title={title}
                keyLine={keyLine}
                background={background}
                hideBackground={hideBackground}
                slides={slides}
                index={index}
                isActive={index === activeIndex}
                isPresented={
                  typeof slide.id === 'number' && slide.id === presentedSlideId
                }
                onSelect={() => onSelect(index)}
                onClone={() => onClone(slide)}
                onDelete={() => onDelete(slide)}
                onProject={onProject ? () => onProject(index) : undefined}
                menuTriggerProps={menuTriggerProps?.(index)}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>

      <button
        type="button"
        data-testid="stage-add-slide"
        onClick={onAdd}
        className="flex items-center justify-center gap-2 px-3 py-2 border-2 border-dashed border-line rounded-lg text-sm text-fg-label hover:border-line-strong hover:text-fg transition-colors"
      >
        <Plus size={16} />
        {t('actions.addSlide')}
      </button>
    </div>
  )
}
