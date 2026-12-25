import { Clapperboard, Image, Palette, Type } from 'lucide-react'
import { useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { BackgroundEditor } from '~/features/background-media'
import { Label } from '~/ui/label/Label'
import { Select } from '~/ui/select'
import { Slider } from '~/ui/slider/Slider'
import { SwitchRow } from '~/ui/switch/SwitchRow'
import { TransitionPreview } from './TransitionPreview'
import {
  applyThemeDesign,
  readThemeDesign,
  restoreTransitions,
  type ThemeDesignChange,
} from './themeDesign'
import type { AnimationType, ScreenWithConfigs } from '../../../types'
import { animationDurations } from '../../../utils/animationDurations'
import { FONT_FAMILY_OPTIONS } from '../../../utils/fontFamilyOptions'
import { isTextEffect } from '../../rendering/text-effects/isTextEffect'
import { animationOptions } from '../animationOptions'
import { SettingsSection } from '../SettingsSection'

interface DesignPanelProps {
  screen: ScreenWithConfigs
  onChange: (update: (screen: ScreenWithConfigs) => ScreenWithConfigs) => void
}

function ColorField({
  label,
  value,
  onChange,
  testId,
}: {
  label: string
  value: string
  onChange: (color: string) => void
  testId: string
}) {
  return (
    <label className="flex items-center justify-between gap-3 py-1.5">
      <span className="text-sm text-fg-body">{label}</span>
      <input
        type="color"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        data-testid={testId}
        className="h-8 w-14 cursor-pointer rounded-lg border border-line-strong bg-field"
      />
    </label>
  )
}

/**
 * The theme's design, like PowerPoint's Design tab: colours, fonts,
 * background and transition, each changed on every slide at once.
 */
export function DesignPanel({ screen, onChange }: DesignPanelProps) {
  const { t } = useTranslation('presentation')
  const design = readThemeDesign(screen)
  const apply = (change: ThemeDesignChange) =>
    onChange((current) => applyThemeDesign(current, change))
  // A text effect takes over how the texts come in and go: trying one and
  // going back to a plain transition gives the theme its own timing again
  const beforeEffect = useRef<ScreenWithConfigs | null>(null)
  const chooseTransition = (transition: AnimationType) => {
    const before = beforeEffect.current
    if (isTextEffect(transition)) {
      if (!isTextEffect(design.transition)) beforeEffect.current = screen
    } else if (before && isTextEffect(design.transition)) {
      beforeEffect.current = null
      onChange((current) =>
        applyThemeDesign(restoreTransitions(current, before), { transition }),
      )
      return
    }
    apply({ transition })
  }

  const fonts = useMemo(
    () =>
      FONT_FAMILY_OPTIONS.map((option) =>
        option.value === 'system-ui'
          ? { ...option, label: t('screens.textStyle.systemDefault') }
          : option,
      ),
    [t],
  )
  // Typing has its own switch: it is for the verses, never the songs
  const transitions = animationOptions(t, ({ value }) => value !== 'typewriter')

  return (
    <div data-testid="theme-design-panel">
      <div className="border-b border-line px-4 py-3">
        <h2 className="text-base font-semibold text-fg">
          {t('templates.design.title')}
        </h2>
        <p className="mt-0.5 text-xs text-fg-hint">
          {t('templates.design.description')}
        </p>
      </div>

      <SettingsSection title={t('templates.design.colors')} icon={Palette}>
        <ColorField
          label={t('templates.design.textColor')}
          value={design.textColor}
          onChange={(textColor) => apply({ textColor })}
          testId="theme-design-text-color"
        />
        <ColorField
          label={t('templates.design.accentColor')}
          value={design.accentColor}
          onChange={(accentColor) => apply({ accentColor })}
          testId="theme-design-accent-color"
        />
        <SwitchRow
          label={t('templates.design.shadow')}
          description={t('templates.design.shadowDescription')}
          checked={design.shadow}
          onCheckedChange={(shadow) => apply({ shadow })}
          testId="theme-design-shadow"
        />
      </SettingsSection>

      <SettingsSection title={t('templates.design.fonts')} icon={Type}>
        <div className="space-y-3">
          <div>
            <Label className="mb-1 block text-xs">
              {t('templates.design.textFont')}
            </Label>
            <Select
              value={design.textFont}
              onChange={(value) => value && apply({ textFont: String(value) })}
              options={fonts}
              testId="theme-design-text-font"
            />
          </div>
          <div>
            <Label className="mb-1 block text-xs">
              {t('templates.design.accentFont')}
            </Label>
            <Select
              value={design.accentFont}
              onChange={(value) =>
                value && apply({ accentFont: String(value) })
              }
              options={fonts}
              testId="theme-design-accent-font"
            />
          </div>
        </div>
      </SettingsSection>

      <SettingsSection title={t('templates.design.background')} icon={Image}>
        <BackgroundEditor
          value={design.background}
          onChange={(background) => background && apply({ background })}
        />
      </SettingsSection>

      <SettingsSection
        title={t('templates.design.transition')}
        icon={Clapperboard}
      >
        <div className="space-y-3">
          <TransitionPreview screen={screen} design={design} />
          <Select
            value={design.transition}
            onChange={(value) => value && chooseTransition(value)}
            options={transitions}
            testId="theme-design-transition"
          />
          <div>
            <Label className="mb-1 block text-xs">
              {t('templates.design.duration')}
            </Label>
            <Slider
              value={[design.transitionMs]}
              onValueChange={([transitionMs]) => apply({ transitionMs })}
              min={animationDurations(design.transition).min}
              max={2000}
              step={50}
              showValue
              formatValue={(value) => `${value} ms`}
            />
          </div>
          <SwitchRow
            label={t('templates.design.typewriter')}
            description={t('templates.design.typewriterDescription')}
            checked={design.typewriter}
            onCheckedChange={(typewriter) => apply({ typewriter })}
            testId="theme-design-typewriter"
          />
        </div>
      </SettingsSection>
    </div>
  )
}
