import { execFile, execFileSync } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";

const BIN = path.join(process.cwd(), "node_modules", ".bin", "wrangler");
const run = promisify(execFile);

export const isRemote = (argv = process.argv) => argv.includes("--remote") || process.env.CONTENT_SOURCE === "remote";
export const target = (remote: boolean) => (remote ? "--remote" : "--local");

type Rows = Record<string, unknown>[];

const wrangler = (args: string[]) =>
  execFileSync(BIN, args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "inherit"] });

/** Runs read statements and returns the rows of each one. */
export function d1Query(sql: string, remote: boolean): Rows[] {
  const stdout = wrangler(["d1", "execute", "DB", target(remote), "--command", sql, "--json"]);
  // Wrangler can print progress lines before the JSON.
  const results = JSON.parse(stdout.slice(stdout.search(/^\[/m))) as { results: Rows }[];
  return results.map((r) => r.results);
}

/** Runs a .sql file of write statements. */
export function d1Exec(file: string, remote: boolean) {
  wrangler(["d1", "execute", "DB", target(remote), "--file", file]);
}

export async function putObject(bucket: string, key: string, file: string, contentType: string, remote: boolean) {
  await run(BIN, ["r2", "object", "put", `${bucket}/${key}`, "--file", file, "--content-type", contentType, target(remote)], {
    maxBuffer: 16 * 1024 * 1024,
  });
}
