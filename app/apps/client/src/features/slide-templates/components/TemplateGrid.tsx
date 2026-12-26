import { Check, LayoutTemplate } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { TemplateGroup } from './TemplateGroup'
import { TemplateThumbnail } from './TemplateThumbnail'
import { useSlideTemplates } from '../hooks/useSlideTemplates'
import { MovingBackgroundStatus } from '../moving-backgrounds/components/MovingBackgroundStatus'
import { movingBackgroundOf } from '../moving-backgrounds/utils/movingBackgroundOf'
import { groupTemplates } from '../utils/groupTemplates'
import { templateDisplayName } from '../utils/templateDisplayName'

interface TemplateGridProps {
  /** The chosen template, or null for `noneLabel`. */
  value: number | null
  onChoose: (templateId: number | null) => void
  /** Offered first when given: "no template of its own" (e.g. the screen's). */
  noneLabel?: string
}

function Choice({
  selected,
  label,
  detail,
  onClick,
  children,
  testId,
}: {
  selected: boolean
  label: string
  detail?: React.ReactNode
  onClick: () => void
  children: React.ReactNode
  testId: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid={testId}
      aria-pressed={selected}
      className={`relative flex min-w-0 flex-col gap-1.5 rounded-lg border border-line p-2 text-left transition-colors ${
        selected ? 'bg-selected' : 'hover:bg-hover'
      }`}
    >
      {children}
      <span className="truncate text-sm font-medium text-fg">{label}</span>
      {detail}
      {selected && (
        <Check
          size={20}
          strokeWidth={2}
          className="absolute top-3 right-3 rounded-full bg-panel p-0.5 text-fg"
        />
      )}
    </button>
  )
}

const GRID_CLASS = 'grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4'

/** Every template drawn as it looks, by kind and season; a click chooses one. */
export function TemplateGrid({
  value,
  onChoose,
  noneLabel,
}: TemplateGridProps) {
  const { t } = useTranslation('presentation')
  const { data: templates = [] } = useSlideTemplates()

  return (
    <div className="space-y-6">
      {noneLabel && (
        <div className={GRID_CLASS}>
          <Choice
            selected={value === null}
            label={noneLabel}
            onClick={() => onChoose(null)}
            testId="template-choice-none"
          >
            <span className="flex aspect-video items-center justify-center rounded-md bg-field">
              <LayoutTemplate
                size={24}
                strokeWidth={1.5}
                className="text-fg-hint"
              />
            </span>
          </Choice>
        </div>
      )}
      {groupTemplates(templates).map((group) => (
        <TemplateGroup key={group.key} group={group.key}>
          <div className={GRID_CLASS}>
            {group.templates.map((template) => (
              <Choice
                key={template.id}
                selected={template.id === value}
                label={templateDisplayName(template, t)}
                detail={
                  <MovingBackgroundStatus name={movingBackgroundOf(template)} />
                }
                onClick={() => onChoose(template.id)}
                testId={`template-choice-${template.id}`}
              >
                <TemplateThumbnail template={template} />
              </Choice>
            ))}
          </div>
        </TemplateGroup>
      ))}
    </div>
  )
}
