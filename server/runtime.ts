import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import type { ApiMap } from "../shared/contracts";
import { parseInput, analyze } from "../shared/operations";
import { createGraph, type Snapshot } from "../shared/snapshot";
import { parseLockfile } from "../shared/parser";
import { fetchOsv } from "./osv";
import { DEMO_DB, loadGraph, persistGraph, readonlyCypher } from "./graph";
export class GraphRuntime {
  private current = DEMO_DB;
  private directory: string | undefined;
  async request<K extends keyof ApiMap>(
    operation: K,
    input: unknown,
  ): Promise<ApiMap[K]["response"]> {
    if (operation === "import") {
      const params = parseInput("import", input);
      let snapshot: Snapshot;
      if (params.mode === "live_osv") {
        const fetched = await fetchOsv(
          parseLockfile(params.lockfileText).packages,
          params.confirmLiveOsv === true,
        );
        snapshot = fetched.snapshot;
        await mkdir("data/scans", { recursive: true });
        await writeFile(
          `data/scans/${randomUUID()}.json`,
          JSON.stringify(fetched),
          { flag: "wx" },
        );
      } else {
        snapshot = JSON.parse(
          await readFile("public/osv-snapshot.json", "utf8"),
        ) as Snapshot;
        snapshot.receipt = {
          ...snapshot.receipt,
          mode: "offline_snapshot",
          queriesSent: 0,
          requestsSent: 0,
        };
      }
      const graph = createGraph(params.lockfileText, snapshot);
      this.directory ??= await mkdtemp(join(tmpdir(), "cveblast-"));
      const path = join(this.directory, `${randomUUID()}.rl`);
      persistGraph(path, graph);
      this.current = path;
      return loadGraph(path) as ApiMap[K]["response"];
    }
    return analyze(operation, input, loadGraph(this.current), (query) =>
      readonlyCypher(query, this.current),
    ) as ApiMap[K]["response"];
  }
  async close(): Promise<void> {
    if (this.directory)
      await rm(this.directory, { recursive: true, force: true });
  }
}
