import { type PlanParam, type PlanText, text } from '../../planText/planText'

/** What an import can't reproduce exactly, each said once, in the person's language (`plan.import.warning.*`). */
export class ImportWarnings {
  private readonly said = new Map<string, PlanText>()

  add(key: string, params?: Record<string, PlanParam>): void {
    const warning = text(`import.warning.${key}`, params)
    this.said.set(JSON.stringify(warning), warning)
  }

  list(): PlanText[] {
    return [...this.said.values()]
  }
}
