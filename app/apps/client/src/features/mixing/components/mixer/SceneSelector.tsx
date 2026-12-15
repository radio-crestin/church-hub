import { Check, ChevronDown, Music } from 'lucide-react'
import { type KeyboardEvent, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SongPickerModal } from '~/features/songs/components'
import { useAnchoredPopover } from '~/ui/popover'
import { type SceneChoice, useSceneChoices } from '../../hooks/useSceneChoices'
import type { LayerRef } from '../../types'
import { layerToParam } from '../../utils/layerParam'
import { sameLayer } from '../../utils/sameLayer'

interface SceneSelectorProps {
  value: LayerRef
  onChange: (layer: LayerRef) => void
}

const GROUPS: SceneChoice['group'][] = ['default', 'scenes', 'songs']

/** The scene on air carries the projector's red ring, said as "on air"; never a Live label. */
function ChoiceName({ choice }: { choice: SceneChoice }) {
  const { t } = useTranslation('mixing')
  return (
    <span className="flex min-w-0 items-center gap-2">
      {choice.isOnAir && (
        <span
          role="img"
          aria-label={t('scenes.onAir')}
          className="h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-live"
        />
      )}
      <span className="truncate">{choice.label}</span>
    </span>
  )
}

function moveFocus(event: KeyboardEvent<HTMLDivElement>) {
  const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]
  if (!step) return
  event.preventDefault()
  const options = [
    ...event.currentTarget.querySelectorAll<HTMLElement>('[data-choice]'),
  ]
  const index = options.indexOf(document.activeElement as HTMLElement)
  options[(index + step + options.length) % options.length]?.focus()
}

/**
 * What the Mixer edits: the default mix, a scene or a song, in groups, the
 * scene on air marked; "Choose a song…" opens the song picker for a song
 * that has no mix yet.
 */
export function SceneSelector({ value, onChange }: SceneSelectorProps) {
  const { t } = useTranslation('mixing')
  const choices = useSceneChoices(value)
  const { anchor, toggle, buttonRef, panelRef } = useAnchoredPopover()
  const [isPickingSong, setIsPickingSong] = useState(false)
  const selected = choices.find((choice) => sameLayer(choice.layer, value))

  useEffect(() => {
    if (!anchor) return
    panelRef.current
      ?.querySelector<HTMLElement>('[aria-selected=true], [data-choice]')
      ?.focus()
  }, [anchor, panelRef])

  const choose = (layer: LayerRef) => {
    toggle()
    onChange(layer)
    buttonRef.current?.focus()
  }

  return (
    <div className="relative min-w-0 flex-1 sm:max-w-md">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={!!anchor}
        aria-label={t('scenes.selectorLabel', { name: selected?.label ?? '' })}
        onClick={toggle}
        data-testid="mixing-scene-selector"
        data-layer={layerToParam(value)}
        className="flex h-11 w-full items-center gap-2 rounded-lg border border-line bg-panel px-3 text-left text-sm font-medium text-fg transition-colors hover:bg-hover focus:outline-none focus-visible:ring-1 focus-visible:ring-focus"
      >
        {selected ? <ChoiceName choice={selected} /> : <span />}
        <ChevronDown
          aria-hidden
          strokeWidth={1.75}
          className="ml-auto h-4 w-4 shrink-0 text-fg-label"
        />
      </button>
      {anchor && (
        <div
          ref={panelRef}
          role="listbox"
          aria-label={t('scenes.selectorTitle')}
          onKeyDown={moveFocus}
          data-testid="mixing-scene-list"
          className="absolute left-0 right-0 top-full z-40 mt-1 max-h-[min(70vh,28rem)] overflow-y-auto rounded-[10px] border border-line bg-panel p-1 shadow-popover scrollbar-thin"
        >
          {GROUPS.map((group) => {
            const inGroup = choices.filter((choice) => choice.group === group)
            return (
              <div
                key={group}
                role="group"
                aria-label={t(`scenes.groups.${group}`)}
              >
                {group !== 'default' && (
                  <p className="px-3 pb-1 pt-3 text-xs text-fg-hint">
                    {t(`scenes.groups.${group}`)}
                  </p>
                )}
                {inGroup.map((choice) => {
                  const isSelected = sameLayer(choice.layer, value)
                  return (
                    <button
                      key={layerToParam(choice.layer)}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      data-choice
                      data-testid={`mixing-scene-option-${layerToParam(choice.layer)}`}
                      onClick={() => choose(choice.layer)}
                      className={`flex min-h-11 w-full items-center gap-2 rounded-md px-3 text-left text-sm text-fg transition-colors hover:bg-hover focus:outline-none focus-visible:ring-1 focus-visible:ring-focus ${isSelected ? 'bg-selected' : ''}`}
                    >
                      <ChoiceName choice={choice} />
                      {choice.count > 0 && (
                        <span className="ml-auto shrink-0 text-xs tabular-nums text-fg-hint">
                          {t('scenes.settingsCount', { count: choice.count })}
                        </span>
                      )}
                      {isSelected && (
                        <Check
                          aria-hidden
                          strokeWidth={2}
                          className={`h-4 w-4 shrink-0 text-fg-label ${choice.count > 0 ? '' : 'ml-auto'}`}
                        />
                      )}
                    </button>
                  )
                })}
                {group === 'songs' && (
                  <button
                    type="button"
                    data-choice
                    data-testid="mixing-scene-choose-song"
                    onClick={() => {
                      toggle()
                      setIsPickingSong(true)
                    }}
                    className="flex min-h-11 w-full items-center gap-2 rounded-md px-3 text-left text-sm text-fg-label transition-colors hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus"
                  >
                    <Music aria-hidden strokeWidth={1.75} className="h-4 w-4" />
                    {t('scenes.chooseSong')}
                  </button>
                )}
              </div>
            )
          })}
        </div>
      )}
      <SongPickerModal
        isOpen={isPickingSong}
        onClose={() => setIsPickingSong(false)}
        onSongSelect={(songId) => {
          setIsPickingSong(false)
          onChange({ scope: 'song', key: String(songId) })
        }}
      />
    </div>
  )
}
