/** How close a point must be to an outline to count as on it. */
export const EDGE_TOLERANCE_M = 0.02

/** How far a corner may be off its plane and still count as flat. */
export const PLANE_TOLERANCE_M = 0.03

/** How far past an edge to look for what lies beside it. */
export const PROBE_M = 0.01

/** The smallest height difference between two ceiling sections that makes a step. */
export const MIN_STEP_M = 0.02

/** A ceiling coming down below this gets a warning. */
export const LOW_CEILING_M = 1.8
