import { DatabaseSync } from "node:sqlite";
import init from "../../migrations/0001_init.sql?raw";
import refunds from "../../migrations/0002_refunds.sql?raw";
import itemSize from "../../migrations/0003_order_item_size.sql?raw";
import instagram from "../../migrations/0004_instagram_cache.sql?raw";
import content from "../../migrations/0005_content.sql?raw";
import publish from "../../migrations/0006_publish.sql?raw";
import pickup from "../../migrations/0007_pickup_links.sql?raw";
import rangePages from "../../migrations/0008_range_pages.sql?raw";
import emailDrafts from "../../migrations/0009_email_drafts.sql?raw";
import emailInstagramCard from "../../migrations/0010_email_instagram_card.sql?raw";

/** Just enough of D1 on top of an in-memory SQLite database to run the admin routes against the real schema. */
class Statement {
  constructor(
    private db: DatabaseSync,
    readonly sql: string,
    private params: unknown[] = [],
  ) {}
  bind(...params: unknown[]) {
    return new Statement(this.db, this.sql, params);
  }
  rows() {
    return this.db.prepare(this.sql).all(...(this.params as never[]));
  }
  async all() {
    return { results: this.rows(), success: true };
  }
  async first() {
    return this.rows()[0] ?? null;
  }
  async run() {
    this.rows();
    return { success: true };
  }
}

export function createTestDb() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("PRAGMA foreign_keys = ON");
  for (const migration of [init, refunds, itemSize, instagram, content, publish, pickup, rangePages, emailDrafts, emailInstagramCard]) sqlite.exec(migration);

  const db = {
    prepare: (sql: string) => new Statement(sqlite, sql),
    async batch(statements: Statement[]) {
      sqlite.exec("BEGIN");
      try {
        const results = statements.map((s) => ({ results: s.rows(), success: true }));
        sqlite.exec("COMMIT");
        return results;
      } catch (err) {
        sqlite.exec("ROLLBACK");
        throw err;
      }
    },
  };
  return { db: db as unknown as D1Database, sqlite };
}
