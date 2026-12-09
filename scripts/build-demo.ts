import { mkdir, readFile, writeFile, access } from "node:fs/promises";
import { createGraph, type Snapshot } from "../shared/snapshot";
import { persistGraph, DEMO_DB, loadGraph } from "../server/graph";
import { summary, minimalFixSet } from "../shared/analysis";
await mkdir("data", { recursive: true });
try {
  await access(DEMO_DB);
  throw new Error("DEMO_DATABASE_EXISTS_REMOVE_EXPLICITLY_OR_USE_NEW_PATH");
} catch (error) {
  if (!(error instanceof Error && "code" in error && error.code === "ENOENT"))
    throw error;
}
const snapshot = JSON.parse(
  await readFile("sample-data/osv-snapshot.json", "utf8"),
) as Snapshot;
snapshot.receipt = {
  ...snapshot.receipt,
  mode: "offline_snapshot",
  queriesSent: 0,
  requestsSent: 0,
};
const graph = createGraph(
  await readFile("sample-data/real-lockfile-sample.json", "utf8"),
  snapshot,
);
persistGraph(DEMO_DB, graph);
const reopened = loadGraph();
await writeFile("public/demo-graph.json", JSON.stringify(reopened));
await writeFile("public/osv-snapshot.json", JSON.stringify(snapshot));
const counts = summary(reopened);
const fixes = minimalFixSet(reopened, 2);
console.log(
  JSON.stringify(
    {
      packages: counts.packages,
      dependencyEdges: counts.dependencyEdges,
      vulnerabilities: counts.vulnerabilities,
      ghostChains: counts.ghostChains,
      fixPackages: fixes.candidates.map((candidate) => candidate.packageName),
      coveredChains: fixes.coveredChains,
      totalChains: fixes.totalChains,
    },
    null,
    2,
  ),
);
