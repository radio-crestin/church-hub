import { valueText } from './valueText'
import type { RoutingSnapshot } from '../../routing/types'
import type { RoutingChange } from '../types'

/** Collects a plan's changes and requirements against a snapshot. */
export class PlanBuilder {
  changes: RoutingChange[] = []
  requires: Record<string, string | number> = {}
  notes: string[] = []
  warnings: string[] = []

  constructor(readonly snapshot: RoutingSnapshot) {}

  value(address: string): string | number | undefined {
    return this.snapshot.values[address]
  }

  /**
   * Wants `address` at `value`; `required` false for what status needn't
   * check (a name). `texts`: `from` and `value` in words where valueText
   * can't tell them alone. True when it is a change.
   */
  want(
    address: string,
    value: string | number,
    purpose: string,
    required = true,
    texts: { from?: string; value?: string } = {},
  ): boolean {
    if (required) this.requires[address] = value
    const from = this.value(address)
    if (from !== undefined && String(from) === String(value)) return false
    if (this.changes.some((c) => c.address === address)) return false
    const kind = this.snapshot.kind
    const fromText =
      from === undefined
        ? undefined
        : (texts.from ?? valueText(kind, address, from))
    const wantedText = texts.value ?? valueText(kind, address, value)
    this.changes.push({
      address,
      value,
      from: from ?? null,
      purpose,
      ...(fromText !== undefined && { fromText }),
      ...(wantedText !== undefined && { valueText: wantedText }),
    })
    return true
  }
}
