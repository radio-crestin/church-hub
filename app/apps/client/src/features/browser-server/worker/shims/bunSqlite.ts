/**
 * `bun:sqlite` in the browser build: the part of it the server uses, on top
 * of sqlite-wasm's synchronous oo1 API. Inside a Web Worker sqlite-wasm is
 * synchronous, so the server's synchronous code (raw `query().all()` and
 * drizzle's `bun-sqlite` driver) runs on it unchanged (T-170 spike).
 */
import type {
  PreparedStatement,
  Database as WasmDatabase,
} from '@sqlite.org/sqlite-wasm'

type Bindable = string | number | bigint | boolean | null | Uint8Array
type Params = unknown[]

/** What the worker gives the shim: how to open the file, and two C calls. */
export interface WasmBackend {
  open: () => WasmDatabase
  lastInsertRowid: (db: WasmDatabase) => number
  inTransaction: (db: WasmDatabase) => boolean
}

let backend: WasmBackend | null = null

/** Set by the worker: where `new Database()` opens (memory or OPFS). */
export function configureShim(wasm: WasmBackend): void {
  backend = wasm
}

function toBinding(
  params: Params,
): Bindable[] | Record<string, Bindable> | undefined {
  if (params.length === 0) return undefined
  const [first] = params
  if (params.length === 1 && Array.isArray(first)) return normalizeList(first)
  if (
    params.length === 1 &&
    first !== null &&
    typeof first === 'object' &&
    !(first instanceof Uint8Array)
  ) {
    const named: Record<string, Bindable> = {}
    for (const [key, value] of Object.entries(first)) {
      named[/^[$:@]/.test(key) ? key : `$${key}`] = normalize(value)
    }
    return named
  }
  return normalizeList(params)
}

function normalizeList(values: unknown[]): Bindable[] {
  return values.map(normalize)
}

function normalize(value: unknown): Bindable {
  if (value === undefined) return null
  if (value instanceof Date) return Math.floor(value.getTime() / 1000)
  return value as Bindable
}

export class Statement {
  private stmt: PreparedStatement
  /** The connection's file this statement was prepared on (Database.reopen). */
  private opened: number

  constructor(
    private readonly owner: Database,
    private readonly sql: string,
  ) {
    this.stmt = owner.compile(sql)
    this.opened = owner.opened
  }

  /** Prepared again once the connection moved to another file. */
  private prepared(): PreparedStatement {
    if (this.opened !== this.owner.opened) {
      this.stmt = this.owner.compile(this.sql)
      this.opened = this.owner.opened
    }
    return this.stmt
  }

  private bound(params: Params): PreparedStatement {
    const stmt = this.prepared()
    stmt.reset(true)
    const binding = toBinding(params)
    if (binding !== undefined) stmt.bind(binding as never)
    return stmt
  }

  all(...params: Params): Record<string, unknown>[] {
    const stmt = this.bound(params)
    const rows: Record<string, unknown>[] = []
    while (stmt.step()) rows.push(stmt.get({}) as Record<string, unknown>)
    stmt.reset()
    return rows
  }

  get(...params: Params): Record<string, unknown> | null {
    const stmt = this.bound(params)
    const row = stmt.step() ? (stmt.get({}) as Record<string, unknown>) : null
    stmt.reset()
    return row
  }

  values(...params: Params): unknown[][] {
    const stmt = this.bound(params)
    const rows: unknown[][] = []
    while (stmt.step()) rows.push(stmt.get([]) as unknown[])
    stmt.reset()
    return rows
  }

  run(...params: Params): { changes: number; lastInsertRowid: number } {
    const stmt = this.bound(params)
    while (stmt.step()) {
      // A RETURNING clause run through run(): its rows are dropped, as in bun.
    }
    stmt.reset()
    return this.owner.lastChange()
  }

  *iterate(...params: Params): IterableIterator<Record<string, unknown>> {
    const stmt = this.bound(params)
    try {
      while (stmt.step()) yield stmt.get({}) as Record<string, unknown>
    } finally {
      stmt.reset()
    }
  }

  finalize(): void {
    // One prepared on a file since closed is finalized already.
    if (this.opened === this.owner.opened) this.stmt.finalize()
  }
}

type TransactionFn<A extends unknown[], R> = ((...args: A) => R) & {
  deferred: (...args: A) => R
  immediate: (...args: A) => R
  exclusive: (...args: A) => R
}

export class Database {
  readonly filename: string
  private db: WasmDatabase
  /** How many times the connection opened a file: its statements follow. */
  opened = 0
  private readonly cache = new Map<string, Statement>()
  private savepointDepth = 0

  /** Bun's statement cache size: the shim's cache has no limit. */
  static MAX_QUERY_CACHE_SIZE = 1000

  constructor(filename = ':memory:') {
    if (!backend) throw new Error('bun:sqlite shim not configured')
    this.filename = filename
    this.db = backend.open()
  }

  /** As bun: true inside any transaction, a raw BEGIN's too. */
  get inTransaction(): boolean {
    return (backend as WasmBackend).inTransaction(this.db)
  }

  /** The wrapped sqlite-wasm handle (to export the database). */
  get wasm(): WasmDatabase {
    return this.db
  }

  lastChange(): { changes: number; lastInsertRowid: number } {
    return {
      changes: this.db.changes(),
      lastInsertRowid: (backend as WasmBackend).lastInsertRowid(this.db),
    }
  }

  /**
   * Closes the file this connection reads and opens the one the shim is
   * now configured for (configureShim): the same connection, its
   * statements prepared again on first use, so whoever holds them (a
   * service, drizzle) goes on unchanged. Never inside a transaction.
   */
  reopen(): void {
    if (this.inTransaction) throw new Error('reopen inside a transaction')
    this.db.close()
    this.db = (backend as WasmBackend).open()
    this.opened++
  }

  /** The statement `sql` prepared on the file open now. */
  compile(sql: string): PreparedStatement {
    return this.db.prepare(sql)
  }

  query(sql: string): Statement {
    let stmt = this.cache.get(sql)
    if (!stmt) {
      stmt = new Statement(this, sql)
      this.cache.set(sql, stmt)
    }
    return stmt
  }

  prepare(sql: string): Statement {
    return new Statement(this, sql)
  }

  run(
    sql: string,
    ...params: Params
  ): { changes: number; lastInsertRowid: number } {
    if (params.length === 0) {
      this.db.exec(sql)
      return this.lastChange()
    }
    const stmt = this.prepare(sql)
    try {
      return stmt.run(...params)
    } finally {
      stmt.finalize()
    }
  }

  exec(
    sql: string,
    ...params: Params
  ): { changes: number; lastInsertRowid: number } {
    return this.run(sql, ...params)
  }

  transaction<A extends unknown[], R>(
    fn: (...args: A) => R,
  ): TransactionFn<A, R> {
    const wrap =
      (begin: string) =>
      (...args: A): R => {
        const nested = this.inTransaction
        const savepoint = `bun_sp_${this.savepointDepth}`
        this.db.exec(nested ? `SAVEPOINT ${savepoint}` : begin)
        this.savepointDepth++
        try {
          const result = fn(...args)
          this.db.exec(nested ? `RELEASE ${savepoint}` : 'COMMIT')
          return result
        } catch (error) {
          this.db.exec(
            nested
              ? `ROLLBACK TO ${savepoint}; RELEASE ${savepoint}`
              : 'ROLLBACK',
          )
          throw error
        } finally {
          this.savepointDepth--
        }
      }
    return Object.assign(wrap('BEGIN'), {
      deferred: wrap('BEGIN DEFERRED'),
      immediate: wrap('BEGIN IMMEDIATE'),
      exclusive: wrap('BEGIN EXCLUSIVE'),
    })
  }

  close(): void {
    for (const stmt of this.cache.values()) stmt.finalize()
    this.cache.clear()
    this.db.close()
  }
}

export default { Database }
