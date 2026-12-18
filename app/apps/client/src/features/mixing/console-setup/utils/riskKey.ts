/** A risk the server names ("off LR", "outside the inputs: freed") as its string key ("off-lr", "outside-the-inputs-freed"). */
export function riskKey(risk: string): string {
  return risk
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}
