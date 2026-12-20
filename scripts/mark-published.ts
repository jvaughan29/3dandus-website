// Records that the site was built from the content in .generated/snapshot.json (production when CONTENT_SOURCE=remote or `--remote`).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { d1Exec, isRemote } from "./lib/wrangler";

const snapshot = JSON.parse(fs.readFileSync(".generated/snapshot.json", "utf8")) as { changedAt: string; keys: string[] };
if (!snapshot.changedAt) throw new Error("snapshot.json has no changedAt");

const q = (s: string) => `'${s.replaceAll("'", "''")}'`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mark-published-"));
const file = path.join(dir, "mark.sql");
fs.writeFileSync(file, `UPDATE publish_state SET published_at = ${q(snapshot.changedAt)}, published_keys = ${q(JSON.stringify(snapshot.keys))} WHERE id = 1;\n`);
try {
  d1Exec(file, isRemote());
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log(`published: ${snapshot.changedAt}, ${snapshot.keys.length} images`);
