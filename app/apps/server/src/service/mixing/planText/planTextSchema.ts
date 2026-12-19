import { z } from 'zod'

import type { PlanParam, PlanText } from './planText'

const planParam: z.ZodType<PlanParam> = z.lazy(() =>
  z.union([z.string(), z.number(), planTextSchema, z.array(planTextSchema)]),
)

/** A PlanText as it is stored (results.json): a key and its params. */
export const planTextSchema: z.ZodType<PlanText> = z.lazy(() =>
  z.object({
    key: z.string(),
    params: z.record(z.string(), planParam).optional(),
  }),
)
