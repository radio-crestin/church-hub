/** A spec's bare name as pip normalises it ("Essentia[full]==2.1" → "essentia"). */
export const packageName = (spec: string) =>
  (spec.trim().match(/^[A-Za-z0-9._-]+/)?.[0] ?? spec)
    .toLowerCase()
    .replace(/[._]+/g, '-')
