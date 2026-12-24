// The parts of Cloudflare D1 the Worker uses, so tests can run the same code on SQLite.
export interface DbStatement {
  bind(...values: unknown[]): DbStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ meta: { changes?: number; last_row_id?: number } }>;
}
export interface Db {
  prepare(sql: string): DbStatement;
  /** Runs them all in one request, and all or nothing: if one fails, none are kept. */
  batch(statements: DbStatement[]): Promise<unknown>;
}
