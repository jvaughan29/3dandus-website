declare module "node:sqlite" {
  export class DatabaseSync {
    constructor(path: string);
    exec(sql: string): void;
    prepare(sql: string): { all(...params: unknown[]): Record<string, unknown>[] };
  }
}
declare module "*.sql?raw" {
  const sql: string;
  export default sql;
}
