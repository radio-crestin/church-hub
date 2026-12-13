/** biome-ignore-all lint/suspicious/noConsole: the probe's answer */
/**
 * Run by a bundled sidecar acting as Bun (BUN_BE_BUN=1), so under that
 * binary's own signature and entitlements (smoke-compiled-sidecar.ts --app).
 * Prints whether JavaScriptCore compiled hot JavaScript with its optimizing
 * JIT, what a WebAssembly function returned after a hot loop (PGlite runs on
 * WebAssembly), and whether a Worker answered. numberOfDFGCompiles is
 * 1000000 when the JIT is off.
 */
import { numberOfDFGCompiles } from 'bun:jsc'

/** (module (func (export "add") (param i32 i32) (result i32) ...)) */
const ADD_WASM = new Uint8Array([
  0, 97, 115, 109, 1, 0, 0, 0, 1, 7, 1, 96, 2, 127, 127, 1, 127, 3, 2, 1, 0, 7,
  7, 1, 3, 97, 100, 100, 0, 0, 10, 9, 1, 7, 0, 32, 0, 32, 1, 106, 11,
])
const CALLS = 2_000_000

function hot(n: number): number {
  let sum = 0
  for (let i = 0; i < n; i++) sum = (sum + i * 3) | 0
  return sum
}

for (let i = 0; i < 2000; i++) hot(10_000)

const { instance } = await WebAssembly.instantiate(ADD_WASM)
const add = instance.exports.add as (a: number, b: number) => number
let wasmTotal = 0
for (let i = 0; i < CALLS; i++) wasmTotal = add(wasmTotal, 1)

const worker = new Worker(
  URL.createObjectURL(
    new Blob(['postMessage(6 * 7)'], { type: 'application/javascript' }),
  ),
)
const fromWorker = await new Promise((resolve) => {
  worker.onmessage = (event) => resolve(event.data)
})
worker.terminate()

console.log(
  JSON.stringify({
    dfgCompiles: numberOfDFGCompiles(hot),
    wasmOk: wasmTotal === CALLS,
    workerOk: fromWorker === 42,
  }),
)
