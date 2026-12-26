import type { SlideTemplate, ThemeSeason } from '../types'

export type TemplateGroupKey = 'own' | 'builtIn' | ThemeSeason

/** As they are offered: the church's own, the built-in ones, then each season's. */
const ORDER: TemplateGroupKey[] = [
  'own',
  'builtIn',
  'christmas',
  'easter',
  'pentecost',
  'harvest',
  'any',
]

const groupOf = (template: SlideTemplate): TemplateGroupKey =>
  template.bundledKey ? (template.season ?? 'builtIn') : 'own'

/** The templates by group (`templates.groups.<key>`), empty groups left out. */
export function groupTemplates<T extends SlideTemplate>(templates: T[]) {
  return ORDER.map((key) => ({
    key,
    templates: templates.filter((template) => groupOf(template) === key),
  })).filter((group) => group.templates.length > 0)
}
