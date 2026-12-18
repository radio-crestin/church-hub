import { MAX_DB, MAX_HZ, MIN_HZ } from './constants'

export const CHART_W = 1000
export const CHART_H = 360

/** Frequency ↔ x (log), dB ↔ y, in the chart's viewBox. */
export const xOf = (freqHz: number) =>
  (Math.log(freqHz / MIN_HZ) / Math.log(MAX_HZ / MIN_HZ)) * CHART_W
export const freqOf = (x: number) =>
  MIN_HZ * (MAX_HZ / MIN_HZ) ** Math.min(1, Math.max(0, x / CHART_W))
export const yOf = (db: number) => ((MAX_DB - db) / (2 * MAX_DB)) * CHART_H
export const dbOf = (y: number) =>
  Math.min(MAX_DB, Math.max(-MAX_DB, MAX_DB - (y / CHART_H) * 2 * MAX_DB))
