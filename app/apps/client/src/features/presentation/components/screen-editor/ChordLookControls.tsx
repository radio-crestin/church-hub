import { useTranslation } from 'react-i18next'

import { Checkbox } from '~/ui/checkbox/Checkbox'
import { Input } from '~/ui/input/Input'
import { Label } from '~/ui/label/Label'
import { Select } from '~/ui/select'
import { Slider } from '~/ui/slider/Slider'
import type { ChordStyle, SongContentConfig } from '../../types'
import { FONT_FAMILY_OPTIONS } from '../../utils/fontFamilyOptions'
import { DEFAULT_CHORD_SCALE } from '../rendering/ChordedText'
import { chordColorFor } from '../rendering/utils/chordColorFor'

interface ChordLookControlsProps {
  song: SongContentConfig
  onChange: (changes: Partial<SongContentConfig>) => void
}

const SAME_AS_LYRICS = ''

/**
 * How a screen draws its chords: their size as a share of the lyrics, font,
 * colour (the key gold that reads on the slide, or the church's own), bold,
 * italic, shadow and the room between a chord and its word.
 */
export function ChordLookControls({ song, onChange }: ChordLookControlsProps) {
  const { t } = useTranslation('presentation')
  const look = song.chordStyle ?? {}
  const lyrics = song.mainText.style
  const setLook = (changes: Partial<ChordStyle>) =>
    onChange({ chordStyle: { ...look, ...changes } })
  const labelClass = 'mb-1 block text-xs text-fg-label'
  const autoColor = chordColorFor(lyrics.color)

  return (
    <div className="space-y-3" data-testid="screen-editor-chord-look">
      <div>
        <Label className={labelClass}>
          {t('screens.songOptions.chordScale')}
        </Label>
        <Slider
          value={[Math.round((song.chordScale ?? DEFAULT_CHORD_SCALE) * 100)]}
          onValueChange={([percent]) => onChange({ chordScale: percent / 100 })}
          min={40}
          max={100}
          step={5}
          showValue
          formatValue={(percent) => `${percent}%`}
          label={t('screens.songOptions.chordScale')}
          testId="screen-editor-chord-scale"
        />
        <p className="mt-1 text-xs text-fg-hint">
          {t('screens.songOptions.chordScaleHint')}
        </p>
      </div>
      <div>
        <Label className={labelClass}>
          {t('screens.songOptions.chordFont')}
        </Label>
        <Select
          value={look.fontFamily ?? SAME_AS_LYRICS}
          onChange={(value) =>
            setLook({ fontFamily: value ? String(value) : undefined })
          }
          options={[
            {
              value: SAME_AS_LYRICS,
              label: t('screens.songOptions.chordFontSameAsLyrics'),
            },
            ...FONT_FAMILY_OPTIONS.filter((o) => o.value !== 'system-ui'),
          ]}
          className="w-full"
        />
      </div>
      <div className="space-y-2">
        <Label className={labelClass}>
          {t('screens.songOptions.chordColor')}
        </Label>
        <Checkbox
          checked={!look.color}
          onCheckedChange={(checked) =>
            setLook({ color: checked ? undefined : autoColor })
          }
          label={t('screens.songOptions.chordColorAuto')}
          id="screen-editor-chord-color-auto"
        />
        {look.color && (
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={look.color}
              onChange={(e) => setLook({ color: e.target.value })}
              aria-label={t('screens.songOptions.chordColor')}
              data-testid="screen-editor-chord-color"
              className="h-8 w-10 cursor-pointer rounded-lg"
            />
            <Input
              value={look.color}
              onChange={(e) => setLook({ color: e.target.value })}
              className="h-8 flex-1"
            />
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Checkbox
          checked={look.bold ?? true}
          onCheckedChange={(checked) => setLook({ bold: !!checked })}
          label={t('screens.textStyle.bold')}
        />
        <Checkbox
          checked={look.italic ?? false}
          onCheckedChange={(checked) => setLook({ italic: !!checked })}
          label={t('screens.textStyle.italic')}
        />
        <Checkbox
          checked={look.shadow ?? lyrics.shadow ?? false}
          onCheckedChange={(checked) => setLook({ shadow: !!checked })}
          label={t('screens.textStyle.shadow')}
        />
      </div>
      <div>
        <Label className={labelClass}>
          {t('screens.songOptions.chordSpacing')}
        </Label>
        <Slider
          value={[Math.round((look.spacing ?? 0) * 100)]}
          onValueChange={([percent]) => setLook({ spacing: percent / 100 })}
          min={0}
          max={50}
          step={5}
          showValue
          formatValue={(percent) => `${percent}%`}
          label={t('screens.songOptions.chordSpacing')}
          testId="screen-editor-chord-spacing"
        />
      </div>
    </div>
  )
}
